import { currentChoices } from './engine';
import type { Choice, Outcome } from './events/types';
import type { Rng } from './rng';
import { coreTraitOf, hasTrait, type CoreTraitId } from './traits';
import type { Effect, GameState } from './types';

/**
 * Auto Simulation (final project, optional feature). A deterministic, rule-based chooser — not
 * machine learning. Each available choice is resolved against a neutral random-number stub
 * (every roll returns 0.5) to see its typical outcome without peeking at the real roll, then
 * scored by rules for the character's core trait plus the character's current needs.
 */

/** Choices that risk death or a criminal record are never taken automatically. */
export const AUTO_NEVER = new Set(['pill', 'drive', 'fight', 'unprotected', 'five', 'toward', 'wait', 'run', 'down']);

const NEUTRAL: Rng = {
  next: () => 0.5,
  int: (min, max) => Math.floor((min + max) / 2),
  chance: (p) => 0.5 < p,
  pick: (items) => items[Math.floor(items.length * 0.5)]!,
  range: (min, max) => (min + max) / 2,
  state: () => 0,
};

const fx = (effects: Effect | undefined, key: keyof Effect) => effects?.[key] ?? 0;

/** Personality rules. Disciplined favors grades; Ambitious skills and networking; Introverted avoids stress; Impulsive favors immediate enjoyment. */
const RULES: Record<CoreTraitId, (outcome: Outcome, choice: Choice) => number> = {
  disciplined: (o) => 2 * fx(o.effects, 'termScore') + fx(o.effects, 'skills') - fx(o.effects, 'stress'),
  ambitious: (o) =>
    fx(o.effects, 'skills') + fx(o.effects, 'network') + fx(o.effects, 'termScore') + fx(o.effects, 'reputation') +
    2 * (o.internship ? 5 : 0) + (o.applications ?? 0) * 0.2 + (o.interviews ?? 0) * 3,
  introverted: (o) => fx(o.effects, 'happiness') - 1.5 * fx(o.effects, 'stress') - Math.max(fx(o.effects, 'social'), 0),
  impulsive: (o, c) => 2 * fx(o.effects, 'happiness') + fx(o.effects, 'social') + (c.wild ? 5 : 0),
};

/** Needs that matter to every personality, weighted by the current state. */
function needs(state: GameState, o: Outcome): number {
  let score = 0;
  score += fx(o.effects, 'money') * (state.money < 150 ? 0.05 : 0.004);
  score -= fx(o.effects, 'debt') * 0.002;
  if (state.stats.stress > 70) score -= 0.6 * fx(o.effects, 'stress');
  if (state.stats.energy < 25) score += 0.5 * fx(o.effects, 'energy');
  if (state.stats.health < 40) score += 0.6 * fx(o.effects, 'health');
  if (state.termScore < 55) score += 0.5 * fx(o.effects, 'termScore');
  if (o.friendship === 'end') score -= 20;
  return score;
}

export interface AutoDecision {
  choiceId: string;
  rule: CoreTraitId | 'default';
  scores: { id: string; score: number }[];
}

export function autoDecide(state: GameState): AutoDecision | null {
  if (state.phase !== 'play') return null;
  const core = coreTraitOf(state.character.traitIds);
  const enabled = currentChoices(state).filter((choice) => !choice.disabled?.(state));
  const allowed = enabled.filter(
    (choice) => !AUTO_NEVER.has(choice.id) && (!choice.wild || hasTrait(state, 'impulsive')),
  );
  const pool = allowed.length ? allowed : enabled.filter((choice) => !AUTO_NEVER.has(choice.id));
  if (!pool.length) return enabled[0] ? { choiceId: enabled[0].id, rule: 'default', scores: [] } : null;
  if (!core) return { choiceId: pool[0]!.id, rule: 'default', scores: [] };

  const scores = pool.map((choice) => {
    const outcome = choice.resolve({ state: structuredClone(state), rng: NEUTRAL });
    const score = outcome.fatal ? -Infinity : RULES[core](outcome, choice) + needs(state, outcome);
    return { id: choice.id, score };
  });
  let best = scores[0]!;
  for (const entry of scores) if (entry.score > best.score) best = entry; // ties keep the earlier choice
  return { choiceId: best.id, rule: core, scores };
}

export function autoChoice(state: GameState): string | null {
  return autoDecide(state)?.choiceId ?? null;
}
