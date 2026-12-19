import * as XLSX from 'xlsx';
import type { RawLesson } from './data';

// Reads an Excel workbook (.xlsx or .xlsm) into lessons, one lesson per sheet, in the same shape as a PDF book.
// Two sheet layouts are understood:
//   vocabulary: a header row "English | French | When to use | Easy pronunciation | IPA", card fields in that order;
//   grammar:    any header row with its own column names; the French and English columns are found by name,
//               and every other column is written into the card's usage note.
// Sheets with no such header (titles, notes) are skipped.

const clean = (v: unknown) => String(v ?? '').replace(/\s+/g, ' ').trim();

// "0 — zero" becomes "zero": number sheets write the numeral before the English word.
const cleanEnglish = (s: string) => s.replace(/^\S+ — /, '');

const isEnglishFrench = (row: string[]) => /^english/i.test(row[0] ?? '') && /french/i.test(row[1] ?? '');

const GRAMMAR_HEADER = /english|french|article|pronoun|verb|owner|question|term/i;

// Sheets that explain how to read the workbook or the keyboard; they hold no cards to learn.
const SKIP_SHEET = /pronunciation guide|alt codes/i;

interface Built { name: string; cards: { id: string; fr: string; en: string; when: string; easy: string; ipa: string }[] }

function vocabCards(rows: string[][], headerIndex: number, idPrefix: string): Built['cards'] {
  const out: Built['cards'] = [];
  rows.slice(headerIndex + 1).forEach((r, i) => {
    const en = cleanEnglish(r[0] ?? ''), fr = r[1] ?? '';
    if (!en || !fr || isEnglishFrench(r)) return;
    out.push({ id: `${idPrefix}-c${headerIndex + 1 + i}`, fr, en, when: r[2] ?? '', easy: r[3] ?? '', ipa: r[4] ?? '' });
  });
  return out;
}

function grammarCards(rows: string[][], headerIndex: number, idPrefix: string): Built['cards'] {
  const header = rows[headerIndex];
  const named = (re: RegExp) => header.findIndex(h => re.test(h));
  const cFr = (() => { const i = named(/french|article|pronoun|verb|owner|question|term/i); return i >= 0 ? i : 0; })();
  const cEn = (() => { const i = named(/^english/i); return i >= 0 && i !== cFr ? i : header.findIndex((_, i) => i !== cFr); })();
  const cEasy = (() => { const i = named(/pronunciation/i); return i >= 0 && !/ipa/i.test(header[i]) ? i : -1; })();
  const cIpa = named(/ipa/i);
  const used = new Set([cFr, cEn, cEasy, cIpa].filter(i => i >= 0));
  const out: Built['cards'] = [];
  rows.slice(headerIndex + 1).forEach((r, i) => {
    const fr = r[cFr] ?? '', en = r[cEn] ?? '';
    if (!fr || !en || fr === en) return;
    if (r.filter(Boolean).length >= 3 && r.some(v => GRAMMAR_HEADER.test(v))) return; // a repeated header
    const notes = r
      .map((v, c) => (used.has(c) || !v ? '' : `${header[c]}: ${v}`))
      .filter(Boolean)
      .join(' · ');
    out.push({
      id: `${idPrefix}-c${headerIndex + 1 + i}`,
      fr,
      en: cleanEnglish(en),
      when: notes,
      easy: cEasy >= 0 ? r[cEasy] ?? '' : '',
      ipa: cIpa >= 0 ? r[cIpa] ?? '' : '',
    });
  });
  return out;
}

// Turns a workbook into lessons for one uploaded book. bookId keeps card ids unique across books.
export function importWorkbook(data: ArrayBuffer, bookTitle: string, bookId: string): RawLesson[] {
  const wb = XLSX.read(data, { type: 'array' });
  const lessons: RawLesson[] = [];
  wb.SheetNames.forEach((sheetName, si) => {
    if (SKIP_SHEET.test(sheetName)) return; // how-to sheets, not learning content
    const sheet = wb.Sheets[sheetName];
    const rows = (XLSX.utils.sheet_to_json(sheet, { header: 1, raw: false, defval: '', blankrows: false }) as unknown[][])
      .map(r => r.map(clean));
    const vocabAt = rows.findIndex(isEnglishFrench);
    let cards: Built['cards'] = [];
    const idPrefix = `${bookId}-s${si}`;
    if (vocabAt >= 0) {
      cards = vocabCards(rows, vocabAt, idPrefix);
    } else {
      const grammarAt = rows.findIndex(r => r.filter(Boolean).length >= 3 && r.some(v => GRAMMAR_HEADER.test(v)));
      if (grammarAt >= 0) cards = grammarCards(rows, grammarAt, idPrefix);
    }
    if (cards.length === 0) return;
    lessons.push({ id: idPrefix, book: bookTitle, name: sheetName, title: sheetName, cards });
  });
  return lessons;
}
