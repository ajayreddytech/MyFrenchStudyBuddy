import * as pdfjs from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { uniqueCards, type RawLesson } from './data';
import { extractBookChunk, type BookChunkCard } from './gemini';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

// Keeps each request small enough for the server to answer in time.
const MAX_CHUNK_CHARS = 6000;
const MAX_PAGES_PER_CHUNK = 3;

// The text of each page, in reading order.
async function readPdfPages(file: File): Promise<string[]> {
  const data = new Uint8Array(await file.arrayBuffer());
  const doc = await pdfjs.getDocument({ data }).promise;
  const pages: string[] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const content = await page.getTextContent();
    const text = content.items
      .map(item => ('str' in item ? `${item.str}${item.hasEOL ? '\n' : ' '}` : ''))
      .join('')
      .replace(/[ \t]+/g, ' ')
      .trim();
    if (text) pages.push(text);
  }
  return pages;
}

// Groups pages into small chunks, so each request is short.
function chunkPages(pages: string[]): string[] {
  const chunks: string[] = [];
  let current: string[] = [];
  let size = 0;
  for (const page of pages) {
    const pageText = page.slice(0, MAX_CHUNK_CHARS);
    const full = current.length >= MAX_PAGES_PER_CHUNK || size + pageText.length > MAX_CHUNK_CHARS;
    if (full && current.length) {
      chunks.push(current.join('\n\n'));
      current = [];
      size = 0;
    }
    current.push(pageText);
    size += pageText.length;
  }
  if (current.length) chunks.push(current.join('\n\n'));
  return chunks;
}

export interface ImportedLesson {
  name: string;
  title: string;
  cards: BookChunkCard[];
}

// Reads the PDF, has Gemini write lessons and cards part by part, then joins the parts into lessons.
// Cards keep the order Gemini gave them, and repeats inside a lesson are removed.
export async function importPdfBook(
  file: File,
  bookTitle: string,
  onProgress: (done: number, total: number) => void,
  signal?: AbortSignal,
): Promise<ImportedLesson[]> {
  const chunks = chunkPages(await readPdfPages(file));
  if (chunks.length === 0) throw new Error('No text was found in this PDF. Scanned pages need text first.');

  const lessons: ImportedLesson[] = [];
  let current = '';
  for (let i = 0; i < chunks.length; i++) {
    if (signal?.aborted) throw new Error('Import cancelled.');
    onProgress(i, chunks.length);
    const found = await extractBookChunk(chunks[i], bookTitle, current, signal);
    for (const l of found) {
      const name = l.name || current || 'Part 1';
      let lesson = lessons.find(x => x.name === name);
      if (!lesson) {
        lesson = { name, title: l.title || name, cards: [] };
        lessons.push(lesson);
      }
      lesson.cards.push(...l.cards);
      current = name;
    }
  }
  onProgress(chunks.length, chunks.length);

  return lessons
    .map(l => ({ ...l, cards: uniqueCards(l.cards.map(c => ({ ...c, fr: c.fr.trim() }))) }))
    .filter(l => l.cards.length > 0);
}

// Turns the imported lessons into the same shape as the built-in book data, with fixed card ids.
export function toRawLessons(bookId: string, bookTitle: string, lessons: ImportedLesson[]): RawLesson[] {
  return lessons.map((l, li) => ({
    id: `${bookId}-l${li}`,
    book: bookTitle,
    name: l.name,
    title: l.title,
    cards: l.cards.map((c, ci) => ({ ...c, id: `${bookId}-l${li}-c${ci}` })),
  }));
}
