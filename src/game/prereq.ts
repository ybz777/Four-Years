import type { GameEvent, Requirement, RequirementValue } from './events/types';
import type { GameState } from './types';

/**
 * Every flag the game reads or writes. Flags live in `GameState.flags`, which is an
 * open record, so the prerequisite-validation test checks references against this list.
 * The first block existed at the starting commit; the second block is new.
 */
export const FLAG_KEYS = [
  // Existing at four-years-project-start
  'brokeYear',
  'declaredMajor',
  'didNotGraduate',
  'disputedFee',
  'dismissed',
  'drank',
  'familyLaptop',
  'forcedMajor',
  'graduated',
  'intimacyTalk',
  'maintenanceTickets',
  'moveInPhotos',
  'pregnancyPath',
  'rentBump',
  'rescinded',
  'resolvedTerm',
  'sti',
  'summerHome',
  'tookUnpaid',
  // Final project
  'academicWarningTerm',
  'academicWarningYear',
  'conductWarning',
  'earlyOfferEmployer',
  'earlyOfferNegotiated',
  'earlyOfferRole',
  'expenseYear',
  'friendConflictYear',
  'friendEndedBeat',
  'friendSupportYear',
  'housingPlan',
] as const;

export type FlagKey = (typeof FLAG_KEYS)[number];

/**
 * The deterministic part of `academics.ts` `resolveTerm`: the term score the student is
 * heading toward before the ±2 random roll. Used by Academic Warning.
 */
export function projectedTermScore(state: GameState): number {
  let score = state.termScore + state.character.luck * 0.25;
  if (state.job?.load === 'heavy') score -= 5;
  else if (state.job?.load === 'medium') score -= 2;
  if (state.job?.research) score += 3;
  if (state.stats.stress > 82) score -= 4;
  if (state.stats.energy < 20) score -= 3;
  return score;
}

/** Derived values a requirement may reference as `derived.<name>`. */
export const DERIVED: Record<string, (state: GameState) => number | string | boolean> = {
  projectedTermScore,
};

function lookup(state: GameState, path: string): unknown {
  if (path.startsWith('derived.')) {
    const fn = DERIVED[path.slice('derived.'.length)];
    return fn ? fn(state) : undefined;
  }
  let node: unknown = state;
  for (const part of path.split('.')) {
    if (node === null || node === undefined || typeof node !== 'object') return undefined;
    node = (node as Record<string, unknown>)[part];
  }
  return node;
}

function resolveValue(state: GameState, value: RequirementValue): unknown {
  if (value !== null && typeof value === 'object') {
    const base = lookup(state, value.ref);
    if (value.add === undefined) return base;
    return typeof base === 'number' ? base + value.add : undefined;
  }
  return value;
}

function holds(state: GameState, req: Requirement): boolean {
  if ('anyOf' in req) return req.anyOf.some((inner) => holds(state, inner));
  const left = lookup(state, req.path);
  const right = resolveValue(state, req.value);
  switch (req.op) {
    case '==':
      return left === right;
    case '!=':
      return left !== right;
    default: {
      if (typeof left !== 'number' || typeof right !== 'number') return false;
      if (req.op === '<') return left < right;
      if (req.op === '<=') return left <= right;
      if (req.op === '>') return left > right;
      return left >= right;
    }
  }
}

export function requirementsHold(state: GameState, requires: readonly Requirement[] | undefined): boolean {
  return !requires || requires.every((req) => holds(state, req));
}

/**
 * Whether the event's own prerequisites hold: years, terms, maxAge, `requires`, `when`.
 * Ignores weight, `once`/seen, recency, and calendar focus, which `engine.ts` applies on top.
 */
export function meetsPrerequisites(event: GameEvent, state: GameState): boolean {
  if (event.years && !event.years.includes(state.time.year)) return false;
  if (event.terms && !event.terms.includes(state.time.term)) return false;
  if (event.maxAge !== undefined && state.time.age > event.maxAge) return false;
  if (!requirementsHold(state, event.requires)) return false;
  if (event.when && !event.when(state)) return false;
  return true;
}

/** Every path a requirement list references (for validation). */
export function requirementPaths(requires: readonly Requirement[] | undefined): string[] {
  const out: string[] = [];
  const walk = (req: Requirement) => {
    if ('anyOf' in req) {
      req.anyOf.forEach(walk);
      return;
    }
    out.push(req.path);
    if (req.value !== null && typeof req.value === 'object') out.push(req.value.ref);
  };
  requires?.forEach(walk);
  return out;
}
