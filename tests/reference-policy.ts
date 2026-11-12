import { currentChoices } from '../src/game/engine';
import type { Outcome } from '../src/game/events/types';
import type { Rng } from '../src/game/rng';
import { coreTraitOf, hasTrait, type CoreTraitId } from '../src/game/traits';
import type { Effect, GameState } from '../src/game/types';

/**
 * A frozen copy of the first Auto Simulation rule set (commit 4e7fe5a), kept only as a fixed
 * yardstick for the wealthy balance check. Game balance is measured with a policy that does not
 * change when the Auto Simulation engine is improved; the live engine is in src/game/auto.ts.
 */
const NEVER = new Set(['pill', 'drive', 'fight', 'unprotected', 'five', 'toward', 'wait', 'run', 'down']);
const NEUTRAL: Rng = {
  next: () => 0.5,
  int: (min, max) => Math.floor((min + max) / 2),
  chance: (p) => 0.5 < p,
  pick: (items) => items[Math.floor(items.length * 0.5)]!,
  range: (min, max) => (min + max) / 2,
  state: () => 0,
};
const fx = (effects: Effect | undefined, key: keyof Effect) => effects?.[key] ?? 0;
const RULES: Record<CoreTraitId, (o: Outcome, wild: boolean) => number> = {
  disciplined: (o) => 2 * fx(o.effects, 'termScore') + fx(o.effects, 'skills') - fx(o.effects, 'stress'),
  ambitious: (o) =>
    fx(o.effects, 'skills') + fx(o.effects, 'network') + fx(o.effects, 'termScore') + fx(o.effects, 'reputation') +
    2 * (o.internship ? 5 : 0) + (o.applications ?? 0) * 0.2 + (o.interviews ?? 0) * 3,
  introverted: (o) => fx(o.effects, 'happiness') - 1.5 * fx(o.effects, 'stress') - Math.max(fx(o.effects, 'social'), 0),
  impulsive: (o, wild) => 2 * fx(o.effects, 'happiness') + fx(o.effects, 'social') + (wild ? 5 : 0),
};
function needs(state: GameState, o: Outcome): number {
  let score = fx(o.effects, 'money') * (state.money < 150 ? 0.05 : 0.004) - fx(o.effects, 'debt') * 0.002;
  if (state.stats.stress > 70) score -= 0.6 * fx(o.effects, 'stress');
  if (state.stats.energy < 25) score += 0.5 * fx(o.effects, 'energy');
  if (state.stats.health < 40) score += 0.6 * fx(o.effects, 'health');
  if (state.termScore < 55) score += 0.5 * fx(o.effects, 'termScore');
  if (o.friendship === 'end') score -= 20;
  return score;
}

export function referenceChoice(state: GameState): string | null {
  if (state.phase !== 'play') return null;
  const core = coreTraitOf(state.character.traitIds);
  const enabled = currentChoices(state).filter((c) => !c.disabled?.(state));
  const allowed = enabled.filter((c) => !NEVER.has(c.id) && (!c.wild || hasTrait(state, 'impulsive')));
  const pool = allowed.length ? allowed : enabled.filter((c) => !NEVER.has(c.id));
  if (!pool.length) return enabled[0]?.id ?? null;
  if (!core) return pool[0]!.id;
  let best = { id: pool[0]!.id, score: -Infinity };
  for (const choice of pool) {
    const o = choice.resolve({ state: structuredClone(state), rng: NEUTRAL });
    const score = o.fatal ? -Infinity : RULES[core](o, Boolean(choice.wild)) + needs(state, o);
    if (score > best.score) best = { id: choice.id, score };
  }
  return best.id;
}
