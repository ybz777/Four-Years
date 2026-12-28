import { describe, expect, it } from 'vitest';
import { autoChoice } from '../src/game/auto';
import { rollLife } from '../src/game/create';
import { isChainEvent } from '../src/game/daily/chains';
import { choose, continueGame, currentChoices, liveWeek, startGame } from '../src/game/engine';
import { graduationOf } from '../src/game/graduation';
import { migrate } from '../src/game/save';
import type { GameState, Pace } from '../src/game/types';
import { autoPlanWeek } from '../src/game/weekAuto';
import { CALDER, honorsFor } from '../src/game/world';
import { FATAL_CHOICES, firstSafeChoice } from './helpers';

/** Prefer a safe choice that can start a chain, so pace checks are not left to chance. */
const CHAIN_STARTS = new Set(['leave', 'office', 'coffee', 'number', 'pizza', 'real', 'circuit', 'one', 'apply', 'study', 'rec', 'honest']);

function journeyChoice(state: GameState): string {
  const safe = currentChoices(state).filter((choice) => !choice.disabled?.(state) && !FATAL_CHOICES.has(choice.id) && !choice.wild);
  return safe.find((choice) => CHAIN_STARTS.has(choice.id))?.id ?? firstSafeChoice(state);
}

function play(pace: Pace, seed: number, reloadAt?: number): { end: GameState; chains: number; years: Set<number>; saved: boolean } {
  let state = startGame({ ...rollLife(seed), pace });
  const years = new Set<number>([state.time.year]);
  let chains = 0;
  let saved = false;
  for (let step = 0; step < 2500 && state.phase !== 'ending' && state.phase !== 'dead'; step += 1) {
    years.add(state.time.year);
    if (state.phase === 'play' && isChainEvent(state.currentEventId)) chains += 1;
    if (reloadAt !== undefined && step === reloadAt) {
      const loaded = migrate(JSON.parse(JSON.stringify(state)));
      if ('error' in loaded) throw new Error(loaded.error);
      state = loaded.state;
      saved = true;
    }
    if (state.phase === 'outcome') {
      state = continueGame(state);
      continue;
    }
    if (state.phase === 'week') throw new Error(`week planner reached without a plan at step ${step}`);
    const choice = autoChoice(state) ?? firstSafeChoice(state);
    const next = choose(state, choice);
    if (next === state) throw new Error(`stuck at ${state.currentEventId}`);
    state = next;
  }
  return { end: state, chains, years, saved };
}

describe('Four-year journey', () => {
  it('reaches graduation on the life pace, survives a reload, and records chains', () => {
    const { end, chains, years, saved } = play('life', 21, 40);
    expect(saved).toBe(true);
    expect([...years].sort()).toEqual([1, 2, 3, 4]);
    expect(end.ending).not.toBeNull();
    expect(end.phase === 'ending' || end.phase === 'dead').toBe(true);
    expect(chains).toBeGreaterThan(0);
    if (end.ending && end.ending.kind !== 'death' && end.ending.kind !== 'dismissed') {
      const grad = graduationOf(end)!;
      expect(grad.name).toBe(end.character.name);
      expect(grad.gpa).toBe(end.ending.gpa);
      if (grad.honors) expect(grad.honors.minGpa).toBeLessThanOrEqual(grad.gpa ?? 0);
      if (!grad.graduated) expect(grad.honors).toBeNull();
    }
  });

  it('runs event chains on classic and weekly paces through a full life', () => {
    for (const pace of ['classic', 'weekly'] as const) {
      let state = startGame({ ...rollLife(pace === 'classic' ? 8 : 9), pace });
      let chains = 0;
      const years = new Set<number>([1]);
      for (let step = 0; step < 800 && state.phase !== 'ending' && state.phase !== 'dead'; step += 1) {
        years.add(state.time.year);
        if (state.phase === 'week') {
          state = liveWeek(state, autoPlanWeek(state).plan);
          continue;
        }
        if (state.phase === 'play' && isChainEvent(state.currentEventId)) {
          chains += 1;
          if (chains === 1) {
            const loaded = migrate(JSON.parse(JSON.stringify(state)));
            if ('error' in loaded) throw new Error(loaded.error);
            expect(loaded.state.daily?.chains).toEqual(state.daily?.chains);
            expect(loaded.state.daily?.chainClock).toBe(state.daily?.chainClock);
            expect(loaded.state.currentEventId).toBe(state.currentEventId);
            state = loaded.state;
          }
        }
        state = state.phase === 'outcome' ? continueGame(state) : choose(state, journeyChoice(state));
      }
      expect(state.ending, pace).not.toBeNull();
      expect(years.has(4), pace).toBe(true);
      expect(chains, pace).toBeGreaterThan(0);
    }
  });

  it('keeps honors tied to the documented cumulative thresholds', () => {
    expect(honorsFor(CALDER, 3.8, true)?.id).toBe('summa-cum-laude');
    expect(honorsFor(CALDER, 3.6, true)?.id).toBe('magna-cum-laude');
    expect(honorsFor(CALDER, 3.4, true)?.id).toBe('cum-laude');
    expect(honorsFor(CALDER, 3.39, true)).toBeNull();
    expect(honorsFor(CALDER, 3.9, false)).toBeNull();
  });
});
