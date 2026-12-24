import type { Card, Lesson } from './data';
import { lessonKey, type ProgressMap } from './progress';
import { learnedIds, type LearnEntry } from './learnLog';

export type Period = 'day' | 'week' | 'month';

// Start and end of the current day, week (Monday to Sunday) or month, in the learner's local time.
export function periodRange(period: Period, now = new Date()): { start: number; end: number; label: string } {
  const y = now.getFullYear();
  const m = now.getMonth();
  const d = now.getDate();
  if (period === 'day') {
    return {
      start: new Date(y, m, d).getTime(),
      end: new Date(y, m, d, 23, 59, 59, 999).getTime(),
      label: 'Today',
    };
  }
  if (period === 'week') {
    const monday = (now.getDay() + 6) % 7; // Monday = 0 ... Sunday = 6
    return {
      start: new Date(y, m, d - monday).getTime(),
      end: new Date(y, m, d - monday + 6, 23, 59, 59, 999).getTime(),
      label: 'This Week (Monday to Sunday)',
    };
  }
  return {
    start: new Date(y, m, 1).getTime(),
    end: new Date(y, m + 1, 0, 23, 59, 59, 999).getTime(),
    label: 'This Month',
  };
}

// What to revise for a period: every card learned in it that is still learned, oldest first,
// and every lesson finished in it that is still complete.
export function revisionFor(period: Period, entries: LearnEntry[], lessons: Lesson[], progress: ProgressMap, now = new Date()) {
  const { start, end, label } = periodRange(period, now);
  const inRange = entries.filter(e => e.at >= start && e.at <= end);

  const cardsById = new Map<string, Card>();
  for (const l of lessons) for (const c of l.cards) cardsById.set(c.id, c);

  // The time each card was last learned in this period. Cards that were deleted or reset are left out.
  const lastLearned = new Map<string, number>();
  for (const e of inRange) {
    if (e.kind === 'card' && e.cardId) lastLearned.set(e.cardId, Math.max(e.at, lastLearned.get(e.cardId) ?? 0));
  }
  const learned = learnedIds(entries, lessons, progress);
  const cards = [...lastLearned.entries()]
    .filter(([id]) => cardsById.has(id) && learned.has(id))
    .sort((a, b) => a[1] - b[1])
    .map(([id]) => cardsById.get(id)!);

  const lessonIds = new Set(inRange.filter(e => e.kind === 'lesson').map(e => e.lessonId));
  const finished = lessons.filter(l => lessonIds.has(l.id) && progress[lessonKey(l.id)] === 'done');

  return { label, cards, lessons: finished };
}
