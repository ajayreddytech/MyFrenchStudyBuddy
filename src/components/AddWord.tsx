import { useState, type FormEvent } from 'react';
import type { Lesson } from '../data';
import { createCard, type NewCardFields } from '../gemini';
import { addCustomCard, newCustomId, type CustomCard } from '../customCards';

interface Props {
  lesson: Lesson;
  uid: string;
  onClose: () => void;
  onAdded: (id: string) => void;
}

// Type just the French word or phrase. Gemini writes the full card, you check it, then save it to this lesson.
export function AddWord({ lesson, uid, onClose, onAdded }: Props) {
  const [word, setWord] = useState('');
  const [draft, setDraft] = useState<NewCardFields | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const make = async (e?: FormEvent) => {
    e?.preventDefault();
    const w = word.trim();
    if (!w || loading) return;
    setLoading(true);
    setError('');
    setDraft(null);
    try {
      setDraft(await createCard(w, lesson.subtitle));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.');
    } finally {
      setLoading(false);
    }
  };

  const save = async () => {
    if (!draft || saving) return;
    setSaving(true);
    setError('');
    const card: CustomCard = { ...draft, id: newCustomId(), lessonId: lesson.id };
    try {
      await addCustomCard(uid, card);
      onAdded(card.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the card.');
      setSaving(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal add-word" role="dialog" aria-label="Add a word" onClick={e => e.stopPropagation()}>
        <h2>Add a word</h2>
        <p className="muted small">Type the French word or phrase. The card is written for you.</p>

        <form className="add-word-form" onSubmit={make}>
          <input
            className="add-word-input"
            value={word}
            onChange={e => { setWord(e.target.value); setDraft(null); }}
            placeholder="e.g. le chat, à tout de suite"
            autoFocus
            disabled={loading || saving}
          />
          <button className="btn ghost small" type="submit" disabled={!word.trim() || loading || saving}>
            {loading ? 'Writing…' : draft ? 'Rewrite' : 'Create card'}
          </button>
        </form>

        {error && <p className="add-word-error">{error}</p>}

        {draft && (
          <dl className="add-word-preview">
            <dt>French</dt><dd>{draft.fr}</dd>
            <dt>English</dt><dd>{draft.en}</dd>
            {draft.when && (<><dt>When to use</dt><dd>{draft.when}</dd></>)}
            {draft.easy && (<><dt>Easy</dt><dd>{draft.easy}</dd></>)}
            {draft.ipa && (<><dt>IPA</dt><dd>{draft.ipa}</dd></>)}
          </dl>
        )}

        <div className="add-word-actions">
          <button className="btn ghost small" type="button" onClick={onClose} disabled={saving}>Cancel</button>
          <button className="btn success small" type="button" onClick={save} disabled={!draft || saving}>
            {saving ? 'Saving…' : 'Save card'}
          </button>
        </div>
      </div>
    </div>
  );
}
