import { cardKey, type Card, type Lesson } from './data';
import type { ProgressMap } from './progress';
import { openCycles, type LearnEntry } from './learnLog';
import { periodRange, type Period } from './revision';

// Spaced repetition, counted from the LAST review (the standard way, as in SuperMemo and Anki):
//   - Read a card on day N. It is reviewed the same day (step 0).
//   - Next review: 1 day after the last review (step 1).
//   - Then 2 days after that review, then 4, then 8, 16, 32 ... each step double the one before.
//   - It never stops. Learning a card again starts its cycle over.
// If every review is done on time, the review days are 0, 1, 3, 7, 15, 31, 63, 127, 255 ...
// If a review is done late, the next step counts from the late day.

// The number of days to wait after the n-th review (n = how many reviews are done so far in this cycle).
export function stepAfter(reviewsDone: number): number {
  if (reviewsDone <= 0) return 0; // the same day the card is read
  if (reviewsDone === 1) return 1; // the next day
  return 2 ** (reviewsDone - 1); // 2, 4, 8, 16 ...
}

// Spaced repetition starts from this day (local midnight). Cards learned before it are not scheduled.
export const SPACED_START = new Date(2026, 11, 24).getTime();

// The menu items under Revise: the day, spaced repetition, week and month.
export type ReviseKind = Period | 'space';

export interface SpacedItem {
  card: Card;
  step: number; // the step this review is for (0, 1, 2, 4, 8 ...), saved with the review
  dueDay: number; // local midnight of the day this review is due
  overdue: boolean; // due on an earlier day and not yet done
}

// Midnight of the day that is `days` after the day of `t`.
const addDays = (t: number, days: number) => {
  const d = new Date(t);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + days).getTime();
};

// The cards to review today: each learned card whose next review day has come. A missed review stays
// on the list until it is done. Each card is on the list once, with its one next review.
export function spacedDue(entries: LearnEntry[], lessons: Lesson[], progress: ProgressMap, now = new Date(), startAt = SPACED_START): SpacedItem[] {
  const today = periodRange('day', now).start;

  const cardsById = new Map<string, Card>();
  for (const l of lessons) for (const c of l.cards) cardsById.set(c.id, c);

  // The open learning cycles: each card's latest learning from the start day on, not ended by a Reset or Undo.
  // Reload Read does not end a cycle, so a reloaded card stays on the schedule.
  const learnedAt = new Map<string, number>();
  for (const [id, c] of openCycles(entries, startAt)) learnedAt.set(id, c.start);

  // The days each card was reviewed since its cycle started. Two reviews on one day count as one
  // (a double tap must not skip a step).
  const reviewDays = new Map<string, Set<number>>();
  for (const e of entries) {
    if (e.kind !== 'review' || !e.cardId) continue;
    const start = learnedAt.get(e.cardId);
    if (start === undefined || e.at < start) continue;
    const day = periodRange('day', new Date(e.at)).start;
    if (!reviewDays.has(e.cardId)) reviewDays.set(e.cardId, new Set());
    reviewDays.get(e.cardId)!.add(day);
  }

  const out: { item: SpacedItem; learned: number }[] = [];
  for (const [id, learned] of learnedAt) {
    const card = cardsById.get(id);
    // Deleted cards are gone for good. Any other card with an open cycle is on the schedule, read or not.
    if (!card || progress[id] === 'deleted') continue;
    const days = [...(reviewDays.get(id) ?? [])];
    const done = days.length;
    // The next review counts from the last review; with no review yet, from the day the card was read.
    const base = done > 0 ? Math.max(...days) : periodRange('day', new Date(learned)).start;
    const step = stepAfter(done);
    const dueDay = addDays(base, step);
    if (dueDay > today) continue;
    out.push({ item: { card, step, dueDay, overdue: dueDay < today }, learned });
  }

  // The stack order, fixed (no random shuffle):
  // 1. Most overdue first: the review whose day came earliest.
  // 2. On the same day, the shorter step first (0, then 1, then 2 ...).
  // 3. Then the card learned earlier.
  // The same French word can sit in two lessons or be added twice. It is shown once: the copy first in the stack.
  const seen = new Set<string>();
  return out
    .sort((a, b) => a.item.dueDay - b.item.dueDay || a.item.step - b.item.step || a.learned - b.learned)
    .map(x => x.item)
    .filter(item => {
      const key = cardKey(item.card.fr);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}
