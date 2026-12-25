import type { Card } from './data';

// A verb card stacks all the forms of one verb, one block per tense. Other cards have no `forms`.
export interface VerbRow {
  fr: string; // as shown, e.g. "il / elle est allé(e)"
  en: string;
  easy: string;
}
export interface VerbTense {
  name: string; // e.g. "Présent"
  use: string; // one short line: when this tense is used
  rows: VerbRow[];
}

// One form as it is spoken and typed: "il / elle est allé(e)" is said "il est allé".
export const spokenForm = (fr: string) => fr.replace(/ \/ elles?\b/, '').replace(/\([^)]*\)/g, '');

// The French to play for a card. A verb card plays every form of one tense, with a short pause between them.
export const speechText = (card: Card, tense = 0) =>
  card.forms ? card.forms[tense].rows.map(r => spokenForm(r.fr)).join('. ') : card.fr;

// The name shown on the card: "être (tous les temps)" is shown as "être".
export const cardTitle = (card: Card) => (card.forms ? card.fr.replace(/ \(.*\)$/, '') : card.fr);

// Tests ask for one form at a time, so a verb card becomes one of its forms, picked at random.
// Forms that sound the same as another one (il parle / ils parlent, allé / allée) are left out: they cannot be told apart by ear.
export function testCard(card: Card): Card {
  if (!card.forms) return card;
  const rows = card.forms.flatMap(t =>
    t.rows.filter((r, i) => !r.fr.includes('(') && !t.rows.slice(0, i).some(x => x.easy === r.easy)));
  if (rows.length === 0) return card;
  const row = rows[Math.floor(Math.random() * rows.length)];
  return { ...card, fr: spokenForm(row.fr), en: row.en, easy: row.easy, ipa: '', forms: undefined };
}
