import { useRef, useState } from 'react';
import { importPdfBook, toRawLessons } from '../pdfBook';
import { newBookId, saveUploadedBook } from '../books';
import { importWorkbook } from '../workbook';

const isWorkbook = (f: File) => /\.(xlsx|xlsm)$/i.test(f.name);

interface Props {
  uid: string;
  onClose: () => void;
  onDone: (title: string) => void;
}

// Pick a PDF book. Its pages are read and turned into lessons and cards, in the same way as the built-in book.
export function UploadBook({ uid, onClose, onDone }: Props) {
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState('');
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  const pick = (f: File | null) => {
    setFile(f);
    setError('');
    if (f && !title.trim()) setTitle(f.name.replace(/\.(pdf|xlsx|xlsm)$/i, ''));
  };

  const start = async () => {
    if (!file || !title.trim() || busy) return;
    const controller = new AbortController();
    abortRef.current = controller;
    setBusy(true);
    setError('');
    setProgress({ done: 0, total: 1 });
    try {
      const bookTitle = title.trim();
      const bookId = newBookId();
      if (isWorkbook(file)) {
        // A workbook already holds its words: each sheet becomes a lesson, with no Gemini step.
        const lessons = importWorkbook(await file.arrayBuffer(), bookTitle, bookId);
        if (lessons.length === 0) throw new Error('No French words were found in this workbook.');
        await saveUploadedBook(uid, { id: bookId, title: bookTitle, lessons });
      } else {
        const lessons = await importPdfBook(file, bookTitle, (done, total) => setProgress({ done, total }), controller.signal);
        if (lessons.length === 0) throw new Error('No French words were found in this PDF.');
        await saveUploadedBook(uid, { id: bookId, title: bookTitle, lessons: toRawLessons(bookId, bookTitle, lessons) });
      }
      onDone(bookTitle);
    } catch (err) {
      if (!controller.signal.aborted) setError(err instanceof Error ? err.message : 'Something went wrong.');
      setBusy(false);
    }
  };

  const cancel = () => {
    abortRef.current?.abort();
    onClose();
  };

  return (
    <div className="modal-backdrop" onClick={busy ? undefined : onClose}>
      <div className="modal add-word" role="dialog" aria-label="Upload a book" onClick={e => e.stopPropagation()}>
        <h2>Upload a book</h2>
        <p className="muted small">A PDF is read page by page and turned into lessons and cards, which can take a few minutes. An Excel workbook (.xlsx or .xlsm) is read directly: each sheet becomes a lesson.</p>

        <input type="file" accept="application/pdf,.pdf,.xlsx,.xlsm" onChange={e => pick(e.target.files?.[0] ?? null)} disabled={busy} />

        <label className="upload-label">Book title
          <input
            className="add-word-input"
            value={title}
            onChange={e => setTitle(e.target.value)}
            placeholder="e.g. My French textbook"
            disabled={busy}
          />
        </label>

        {progress && (
          <div className="upload-progress">
            <div className="lv-progress-track"><div style={{ width: `${Math.round((progress.done / progress.total) * 100)}%` }} /></div>
            <p className="muted small">{busy ? `Reading part ${Math.min(progress.done + 1, progress.total)} of ${progress.total}…` : ''}</p>
          </div>
        )}

        {error && <p className="add-word-error">{error}</p>}

        <div className="add-word-actions">
          <button className="btn ghost small" type="button" onClick={cancel}>{busy ? 'Stop' : 'Cancel'}</button>
          <button className="btn success small" type="button" onClick={start} disabled={!file || !title.trim() || busy}>
            {busy ? 'Reading…' : 'Upload And Read'}
          </button>
        </div>
      </div>
    </div>
  );
}
