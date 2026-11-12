import { clamp } from './rng';
import { traitFlag } from './traits';
import type { BackgroundId, GameState } from './types';

/**
 * Planned design values from the approved proposal. Each probability is rolled with
 * `rng.chance(p)` on the persisted RNG, like the existing events.
 */

/** Underage Party Incident, "Talk your way out". */
export function talkOutChance(state: GameState): number {
  return clamp(
    0.4 + 0.15 * traitFlag(state, 'charming') + 0.1 * traitFlag(state, 'disciplined') - 0.15 * traitFlag(state, 'impulsive'),
    0.1,
    0.7,
  );
}

/** Scholarship Opportunity. `withLetter` is the mentor-letter application. */
export function scholarshipChance(state: GameState, withLetter: boolean): number {
  const gpa = state.gpa ?? 0;
  return clamp(
    0.35 + 0.3 * (gpa - 3.0) + 0.1 * Math.min(state.recommendations, 2) + (withLetter ? 0.15 : 0),
    0.2,
    0.85,
  );
}

const AWARDS: Partial<Record<BackgroundId, number>> = {
  low: 4500,
  'lower-middle': 2200,
  middle: 1500,
  'upper-middle': 800,
};

export function scholarshipAward(backgroundId: BackgroundId): number {
  return AWARDS[backgroundId] ?? 0;
}

/** A successful award pays down debt first; any remainder goes to savings. */
export function splitAward(debt: number, award: number): { debt: number; money: number } {
  const toDebt = Math.min(Math.max(0, debt), award);
  return { debt: -toDebt, money: award - toDebt };
}

/** Internship Opportunity, "Negotiate". */
export function internshipNegotiationChance(state: GameState): number {
  return clamp(0.5 + 0.2 * traitFlag(state, 'ambitious') + 0.05 * Math.min(state.projects, 2), 0.3, 0.8);
}

/** Graduation Job Offer, "Negotiate". */
export function jobOfferNegotiationChance(state: GameState): number {
  return clamp(
    0.45 +
      0.2 * traitFlag(state, 'ambitious') +
      0.05 * Math.min(state.interviews, 3) +
      0.1 * (state.internships.length >= 1 ? 1 : 0),
    0.25,
    0.85,
  );
}

/** Unexpected Expense cost: a car repair if the character owns a car, otherwise a phone repair. */
export function expenseCost(state: GameState): number {
  return state.character.hasCar ? 680 : 260;
}

/** Formats a probability for choice details, e.g. 0.4 → "40%". */
export function formulaPct(p: number): string {
  return `${Math.round(p * 100)}%`;
}

/** Finale penalty for a conduct warning from the Underage Party Incident. */
export const CONDUCT_WARNING_PENALTY = 3;
