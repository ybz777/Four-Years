import { backgroundById } from './backgrounds';
import { currentChoices, getEvent } from './engine';
import { planRent } from './housing';
import type { Choice, Outcome } from './events/types';
import type { Rng } from './rng';
import { isCoreTrait, traitById } from './traits';
import type { GameState, TraitId } from './types';

import { t } from '../i18n/text';
/**
 * Auto Simulation: a deterministic, personality-driven decision system (not machine learning,
 * not random). For every available choice it:
 *   1. resolves the choice's real outcome function at seven fixed probability levels (finer near
 *      zero so rare disasters are noticed) and takes the probability-weighted average, so
 *      chance-based choices are judged by their spread of results, not one lucky roll;
 *   2. turns those consequences into features (grades, money, debt, stress, career, …);
 *   3. scores the features with weights built from the character's whole personality —
 *      the core trait at full strength, each secondary trait at half strength — adjusted
 *      for the character's current needs (low money, failing grades, high stress, …).
 * The highest score wins; ties go to the choice listed first.
 */

/**
 * Choice ids that are reckless on every event that uses them. Never taken automatically
 * while another enabled choice exists.
 *
 * `wait` is not in this set. On medical-crisis it can be fatal, so it is banned only there.
 * On almost-offer the same id is a non-fatal reply, and a global ban forced Auto to rescind
 * the offer whenever a friend was available.
 */
export const AUTO_NEVER = new Set(['pill', 'drive', 'fight', 'unprotected', 'five', 'toward', 'run', 'down']);

const EVENT_NEVER: Record<string, ReadonlySet<string>> = {
  'medical-crisis': new Set(['wait']),
};

function autoForbidden(eventId: string, choiceId: string): boolean {
  return AUTO_NEVER.has(choiceId) || (EVENT_NEVER[eventId]?.has(choiceId) ?? false);
}

export const FEATURES = [
  'grades', 'money', 'debt', 'stress', 'happiness', 'energy', 'health', 'social',
  'reputation', 'skills', 'network', 'career', 'relationships', 'risk', 'thrill', 'crowd',
] as const;
export type Feature = (typeof FEATURES)[number];
export type Features = Record<Feature, number>;
type Weights = Partial<Record<Feature, number>>;

const LABELS: Record<Feature, string> = {
  grades: 'grades', money: 'money', debt: t('avoiding debt'), stress: t('lower stress'), happiness: 'enjoyment',
  energy: 'energy', health: 'health', social: t('social life'), reputation: 'reputation', skills: 'skills',
  network: 'networking', career: t('career prospects'), relationships: 'relationships', risk: 'safety', thrill: 'excitement',
  crowd: t('a lively crowd'),
};

/** What every student cares about a little. Money and debt are per dollar. */
const BASE: Features = {
  grades: 1, money: 0.008, debt: -0.009, stress: -0.6, happiness: 0.6, energy: 0.25, health: 0.6, social: 0.3,
  reputation: 0.3, skills: 0.5, network: 0.4, career: 1, relationships: 0.4, risk: 1, thrill: 0, crowd: 0,
};

/**
 * How each trait shifts those weights. The four core traits follow the approved rules:
 * Disciplined → grades, responsible money, avoids risk and impulse.
 * Ambitious → career, skills, networking; accepts short-term stress for the future.
 * Introverted → lower stress, avoids crowds and confrontation; keeps (does not reject) friendships.
 * Impulsive → immediate enjoyment and excitement; less weight on long-term consequences and risk.
 */
export const TRAIT_WEIGHTS: Record<TraitId, Weights> = {
  disciplined: { grades: 2.2, money: 0.01, debt: -0.012, risk: 1.5, thrill: -4, happiness: -0.2, career: 0.4, energy: 0.15 },
  ambitious: { career: 2.5, skills: 1.2, network: 1.2, reputation: 0.6, grades: 0.6, stress: 0.3, energy: 0.1 },
  introverted: { stress: -0.9, social: -0.7, happiness: 0.2, energy: 0.3, relationships: 0.1, thrill: -1.5, crowd: -8 },
  impulsive: { crowd: 2, happiness: 1.6, social: 0.7, thrill: 4, risk: -0.6, grades: -0.6, money: -0.004, debt: 0.003, career: -0.3, energy: -0.1 },
  'night-owl': { grades: 0.2, energy: -0.1 },
  'people-pleaser': { relationships: 0.6, social: 0.3 },
  anxious: { stress: -0.6, risk: 0.8 },
  charming: { social: 0.5, reputation: 0.3, crowd: 1 },
  blunt: { reputation: -0.15, relationships: -0.1 },
  frugal: { money: 0.012, debt: -0.008 },
  bookish: { grades: 0.8, skills: 0.3, social: -0.2 },
  resilient: { stress: 0.3 },
  competitive: { grades: 0.5, career: 0.5 },
  lonely: { relationships: 0.6, social: 0.4, crowd: 1 },
  optimistic: { happiness: 0.4, risk: -0.2 },
  cynical: { reputation: -0.2, network: -0.2 },
  caretaker: { relationships: 0.8 },
};

export interface Personality {
  core: TraitId | null;
  secondary: TraitId[];
  weights: Features;
  summary: string;
}

/**
 * Builds the weights from the full trait profile. The first core trait is the "core" and counts
 * fully; the other traits count half. (Saves from the starting commit may have no core trait or
 * two of them — every trait is still used.)
 */
export function personalityOf(traitIds: readonly TraitId[]): Personality {
  const core = traitIds.find((id) => isCoreTrait(id)) ?? null;
  const secondary = traitIds.filter((id) => id !== core);
  const weights: Features = { ...BASE };
  const add = (trait: TraitId, strength: number) => {
    for (const [feature, value] of Object.entries(TRAIT_WEIGHTS[trait] ?? {})) {
      weights[feature as Feature] += (value as number) * strength;
    }
  };
  if (core) add(core, 1);
  for (const trait of secondary) add(trait, core ? 0.5 : 0.75);
  const names = [core ? `${traitById(core).name} (core)` : null, ...secondary.map((id) => traitById(id).name)].filter(Boolean);
  return { core, secondary, weights, summary: names.join(', ') };
}

/** A fixed-probability RNG: every roll returns `v`. */
function levelRng(v: number): Rng {
  return {
    next: () => v,
    int: (min, max) => min + Math.floor(v * (max - min + 1)),
    chance: (p) => v < p,
    pick: (items) => items[Math.min(items.length - 1, Math.floor(v * items.length))]!,
    range: (min, max) => min + v * (max - min),
    state: () => 0,
  };
}
/**
 * Probability levels at which each choice is resolved, each weighted by the share of the 0–1 range
 * it stands for. The fine steps near 0 make rare outcomes (a 3.5% or 6% chance of disaster) count
 * in proportion to their probability instead of being missed. The weights sum to 1.
 */
const LEVELS: { rng: Rng; weight: number }[] = [
  { v: 0.02, weight: 0.035 },
  { v: 0.05, weight: 0.04 },
  { v: 0.1, weight: 0.125 },
  { v: 0.3, weight: 0.2 },
  { v: 0.5, weight: 0.2 },
  { v: 0.7, weight: 0.2 },
  { v: 0.9, weight: 0.2 },
].map(({ v, weight }) => ({ rng: levelRng(v), weight }));

/**
 * A job's grade cost per term in the existing rules: beginTerm (−4 heavy / −2 medium) plus
 * resolveTerm (−5 heavy / −2 medium), weighted for the terms it is likely to last.
 */
const LOAD_GRADE_COST = { light: 0, medium: 6, heavy: 13 } as const;

/** The consequences of one resolved outcome, as features. */
/** Venues where taking part means a crowd: house parties, career fairs, the club fair. */
const CROWDED = new Set(['party', 'career']);

export function featuresOf(state: GameState, choice: Choice, outcome: Outcome, crowded = false): Features {
  const fx = outcome.effects ?? {};
  const f: Features = Object.fromEntries(FEATURES.map((key) => [key, 0])) as Features;
  f.grades = fx.termScore ?? 0;
  f.money = fx.money ?? 0;
  f.debt = fx.debt ?? 0;
  f.stress = fx.stress ?? 0;
  f.happiness = fx.happiness ?? 0;
  f.energy = fx.energy ?? 0;
  f.health = fx.health ?? 0;
  f.social = fx.social ?? 0;
  f.reputation = fx.reputation ?? 0;
  f.skills = fx.skills ?? 0;
  f.network = fx.network ?? 0;

  // Taking or leaving a job changes income, grades, and stress for weeks to come.
  if ('job' in outcome) {
    const next = outcome.job ?? null;
    if (next && !state.job) {
      f.money += next.weekly * 12; // about one term of pay, matching the per-term grade cost
      f.grades -= LOAD_GRADE_COST[next.load];
      f.stress += next.stress * 3;
      f.skills += next.skill * 2;
    } else if (!next && state.job) {
      f.money -= state.job.weekly * 12;
      f.grades += LOAD_GRADE_COST[state.job.load];
      f.stress -= state.job.stress * 3;
    }
  }

  // Long-term career signals.
  f.career += (outcome.applications ?? 0) * 0.3 + (outcome.interviews ?? 0) * 4 + (outcome.projects ?? 0) * 4;
  f.career += (outcome.recommendations ?? 0) * 4 + (outcome.gradIntent ?? 0) * 1.5 + (outcome.offers ?? 0) * 10;
  if (outcome.research) f.career += 4;
  if (outcome.internship) f.career += outcome.internship.paid ? 14 : 10;
  if (outcome.flags?.earlyOfferEmployer) f.career += 25;
  if (outcome.flags?.earlyOfferNegotiated) f.career += 8;
  if (outcome.flags?.rescinded) f.career -= 10;
  if (outcome.ending) {
    const kind = outcome.ending.kind;
    if (kind === 'employed') f.career += 40;
    else if (kind === 'gradschool') {
      f.career += 30;
      f.grades += 10;
    } else if (kind === 'unemployed') f.career += 5;
    else if (kind === 'uncertain') {
      f.happiness += 5;
      f.stress -= 5;
    }
  }

  // Moving Out: a housing plan changes next year's costs and living situation. The yearly cost
  // difference against a typical apartment (about $1,217/month) is counted at one quarter,
  // because it is a year away; living with others adds social contact, living alone quiet.
  const plan = outcome.flags?.housingPlan;
  if (plan === 'shared' || plan === 'solo' || plan === 'dorm') {
    const bg = backgroundById(state.character.backgroundId);
    const typical = 1217 * 12 * (1 - bg.rentHelp);
    const cost = plan === 'dorm' ? 15000 * (1 - bg.aid) * (1 - bg.parentShare) : (planRent(plan) ?? 0) * 12 * (1 - bg.rentHelp);
    f.money += (typical - cost) * 0.25;
    if (plan === 'dorm') { f.social += 3; f.stress += 2; }
    if (plan === 'shared') f.social += 2;
    if (plan === 'solo') { f.stress -= 3; f.social -= 1; }
  }

  // Relationships: the close friend counts most; ending a friendship is a serious loss.
  for (const change of outcome.rel ?? []) {
    const weight = change.who === 'friend' ? 1 : change.who === 'interest' ? 0.8 : 0.5;
    f.relationships += ((change.affection ?? 0) + 0.5 * (change.trust ?? 0)) * weight;
  }
  const day = outcome.daily;
  if (day) {
    for (const activity of day.focus ?? []) {
      if (activity === 'study') f.grades += 0.5;
      if (activity === 'rest') { f.energy += 4; f.stress -= 1; }
      if (activity === 'party') { f.crowd += 1; f.thrill += 1; f.happiness += 2; }
      if (activity === 'shift') f.money += (state.job?.weekly ?? 0) * 0.3;
      if (activity === 'job-hunt') f.money += 60;
      if (activity === 'career' || activity === 'project') f.career += 0.6;
      if (activity === 'exercise') f.health += 1;
    }
    if (day.skip) f.grades -= 1.5;
    if (day.quit && state.job) {
      f.money -= state.job.weekly * 12;
      f.grades += LOAD_GRADE_COST[state.job.load];
    }
    if (day.bond) f.relationships += day.bond.affection + 0.5 * (day.bond.trust ?? 0);
    if (day.with) f.relationships += 1.5;
    if (day.meet) f.social += 2;
    if (day.invite) f.relationships += day.invite.accept ? 2 : -2;
  }
  if (outcome.friendship === 'end') f.relationships -= 40;
  if (outcome.friendship === 'restore') f.relationships += 25;

  // Risks and consequences that outlast the week.
  if (outcome.record) f.risk -= 40;
  f.risk -= (outcome.hospitalizations ?? 0) * 25;
  if (outcome.flags?.conductWarning) f.risk -= 8;
  if (outcome.pregnant) f.risk -= 15;
  if (outcome.fatal) f.risk -= 1000;

  if (choice.wild) f.thrill += 1;
  // Joining in at a crowded venue (gaining social contact there) is what introverts avoid.
  if (crowded && (fx.social ?? 0) > 0) f.crowd += 1;
  return f;
}

/** Current needs raise the weight of whatever the character is short on. */
export function needsAdjusted(state: GameState, weights: Features): Features {
  const w = { ...weights };
  if (state.money < 150) w.money *= 5;
  else if (state.money < 600) w.money *= 2;
  if (state.debt > 20000) w.debt *= 1.5;
  if (state.termScore < 55 || state.probation) w.grades *= 1.8;
  // Stress above 74 lowers the term score, and above 82 lowers it again at finals.
  if (state.stats.stress > 74) w.stress = Math.min(w.stress, -0.6) * 2.2;
  else if (state.stats.stress > 60) w.stress = Math.min(w.stress, -0.6) * 1.4;
  if (state.stats.energy < 25) w.energy *= 2;
  if (state.stats.health < 40) w.health *= 2;
  return w;
}

export interface ScoredChoice {
  id: string;
  label: string;
  score: number;
  features: Features;
}

export interface AutoDecision {
  choiceId: string;
  label: string;
  personality: string;
  /** Plain-language reason: the strongest personality-weighted factors behind the pick. */
  reason: string;
  scores: ScoredChoice[];
}

/** `snapshot` is a private copy of the state, so resolving can never touch the real game. */
function averageFeatures(state: GameState, snapshot: GameState, choice: Choice, crowded: boolean): Features {
  const sum: Features = Object.fromEntries(FEATURES.map((key) => [key, 0])) as Features;
  for (const { rng, weight } of LEVELS) {
    const outcome = choice.resolve({ state: snapshot, rng });
    const features = featuresOf(state, choice, outcome, crowded);
    // A fatal outcome scores −1000 risk at its level, so it weighs in proportion to its likelihood.
    for (const key of FEATURES) sum[key] += features[key] * weight;
  }
  return sum;
}

function explain(chosen: ScoredChoice, others: ScoredChoice[], weights: Features): string {
  const contribution = (key: Feature) => {
    const rest = others.length ? others.reduce((acc, other) => acc + other.features[key], 0) / others.length : 0;
    return (chosen.features[key] - rest) * weights[key];
  };
  const top = FEATURES.map((key) => ({ key, value: contribution(key) }))
    .filter((entry) => entry.value > 0.5)
    .sort((a, b) => b.value - a.value)
    .slice(0, 2)
    .map((entry) => LABELS[entry.key]);
  return top.length ? `favors ${top.join(' and ')}` : t('the most balanced option');
}

/**
 * Picks the available choice that best fits the character's personality and current state.
 * Returns null only when no choice can be taken (nothing enabled).
 */
export function autoDecide(state: GameState): AutoDecision | null {
  if (state.phase !== 'play') return null;
  const personality = personalityOf(state.character.traitIds);
  const enabled = currentChoices(state).filter((choice) => !choice.disabled?.(state));
  const allowed = enabled.filter((choice) => !autoForbidden(state.currentEventId, choice.id));
  const pool = allowed.length ? allowed : enabled;
  if (!pool.length) return null;
  const weights = needsAdjusted(state, personality.weights);
  // A crowded party is itself stressful for an introvert, so a stress spike should not send them in.
  if (state.currentEventId === 'party' && state.character.traitIds.includes('introverted')) weights.crowd -= 6;
  const event = getEvent(state.currentEventId);
  const venue = typeof event.location === 'function' ? event.location(state) : event.location;
  const crowded = CROWDED.has(venue) || event.id === 'club-fair' || event.id === 'future-leaders';
  const snapshot = structuredClone(state);
  const scores: ScoredChoice[] = pool.map((choice) => {
    const features = averageFeatures(state, snapshot, choice, crowded);
    const score = FEATURES.reduce((acc, key) => acc + features[key] * weights[key], 0);
    return { id: choice.id, label: choice.label, score, features };
  });
  let best = scores[0]!;
  for (const entry of scores) if (entry.score > best.score + 1e-9) best = entry; // ties keep the earlier choice
  return {
    choiceId: best.id,
    label: best.label,
    personality: personality.summary,
    reason: explain(best, scores.filter((entry) => entry !== best), weights),
    scores,
  };
}

export function autoChoice(state: GameState): string | null {
  return autoDecide(state)?.choiceId ?? null;
}
