/**
 * Pure SM-2 spaced repetition interval scheduler for ChatterlyAI Study Decks.
 * Rating mapping:
 * - "again" (quality 1): reset repetitions, review again today/tomorrow
 * - "hard"  (quality 3): slight ease penalty, short interval
 * - "good"  (quality 4): standard SM-2 interval growth
 * - "easy"  (quality 5): bonus ease & 1.3x interval multiplier
 */

const QUALITY_MAP = {
  again: 1,
  hard: 3,
  good: 4,
  easy: 5,
};

export function calculateSm2NextState(card = {}, rating = "good", now = new Date()) {
  const quality = QUALITY_MAP[String(rating).toLowerCase()] ?? 4;
  const prevReps = Number.isFinite(card.repetitions) ? card.repetitions : 0;
  const prevInterval = Number.isFinite(card.intervalDays) ? card.intervalDays : 0;
  const prevEase = Number.isFinite(card.easeFactor) ? card.easeFactor : 2.5;

  let repetitions = prevReps;
  let intervalDays = prevInterval;

  if (quality < 3) {
    repetitions = 0;
    intervalDays = 1;
  } else {
    repetitions = prevReps + 1;
    if (repetitions === 1) {
      intervalDays = 1;
    } else if (repetitions === 2) {
      intervalDays = 6;
    } else {
      intervalDays = Math.round(prevInterval * prevEase);
    }
    if (quality === 3) {
      intervalDays = Math.max(1, Math.round(intervalDays * 0.8));
    } else if (quality === 5) {
      intervalDays = Math.max(2, Math.round(intervalDays * 1.3));
    }
  }

  let easeFactor =
    prevEase + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02));
  easeFactor = Math.max(1.3, Number(easeFactor.toFixed(2)));

  const nextReviewAt = new Date(now.getTime() + intervalDays * 24 * 60 * 60 * 1000);

  return {
    repetitions,
    intervalDays,
    easeFactor,
    lastQuality: quality,
    lastReviewedAt: now,
    nextReviewAt,
  };
}
