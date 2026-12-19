import { useState, type FormEvent } from 'react';
import { cardKey, type Lesson } from '../data';
import { createCard, type NewCardFields } from '../gemini';
import { addCustomCard, newCustomId, type CustomCard } from '../customCards';

interface Props {
  lesson: Lesson;
  uid: string;
  existing: string[]; // French of every card already in this lesson
  onClose: () => void;
  onAdded: (id: string) => void;
}

// Type just the French word or phrase. Gemini writes the full card with accents and pronunciation.
// The preview fields stay editable, so you can fix anything before saving. A word already in the lesson is not saved twice.
export function AddWord({ lesson, uid, existing, onClose, onAdded }: Props) {
  const [word, setWord] = useState('');
  const [fields, setFields] = useState<NewCardFields | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const make = async (e?: FormEvent) => {
    e?.preventDefault();
    const w = word.trim();
    if (!w || loading) return;
    setLoading(true);
    setError('');
    setFields(null);
    try {
      setFields(await createCard(w, lesson.subtitle));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.');
    } finally {
      setLoading(false);
    }
  };

  const edit = (key: keyof NewCardFields, value: string) =>
    setFields(f => (f ? { ...f, [key]: value } : f));

  const canSave = Boolean(fields && fields.fr.trim() && fields.en.trim()) && !saving;

  const save = async () => {
    if (!fields || !canSave) return;
    const dup = existing.find(f => cardKey(f) === cardKey(fields.fr));
    if (dup) {
      setError(`"${dup}" is already in this lesson, so it was not added again.`);
      return;
    }
    setSaving(true);
    setError('');
    const card: CustomCard = {
      id: newCustomId(),
      lessonId: lesson.id,
      fr: fields.fr.trim(),
      en: fields.en.trim(),
      when: fields.when.trim(),
      easy: fields.easy.trim(),
      ipa: fields.ipa.trim(),
    };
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
        <p className="muted small">Type the word or phrase, as plain text is fine. The card is written for you, then you can check it.</p>

        <form className="add-word-form" onSubmit={make}>
          <input
            className="add-word-input"
            value={word}
            onChange={e => { setWord(e.target.value); setFields(null); }}
            placeholder="e.g. ca va, chat, a tout de suite"
            autoFocus
            disabled={loading || saving}
          />
          <button className="btn ghost small" type="submit" disabled={!word.trim() || loading || saving}>
            {loading ? 'Writing…' : fields ? 'Rewrite' : 'Create Card'}
          </button>
        </form>

        {error && <p className="add-word-error">{error}</p>}

        {fields && (
          <div className="add-word-preview">
            <label>French
              <input value={fields.fr} onChange={e => edit('fr', e.target.value)} disabled={saving} />
            </label>
            <label>English
              <input value={fields.en} onChange={e => edit('en', e.target.value)} disabled={saving} />
            </label>
            <label>When to use
              <textarea rows={3} value={fields.when} onChange={e => edit('when', e.target.value)} disabled={saving} />
            </label>
            <label>Easy
              <input value={fields.easy} onChange={e => edit('easy', e.target.value)} disabled={saving} />
            </label>
            <label>IPA
              <input value={fields.ipa} onChange={e => edit('ipa', e.target.value)} disabled={saving} />
            </label>
          </div>
        )}

        <div className="add-word-actions">
          <button className="btn ghost small" type="button" onClick={onClose} disabled={saving}>Cancel</button>
          <button className="btn success small" type="button" onClick={save} disabled={!canSave}>
            {saving ? 'Saving…' : 'Save Card'}
          </button>
        </div>
      </div>
    </div>
  );
}
