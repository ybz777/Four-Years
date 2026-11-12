import { describe, expect, it } from 'vitest';
import { rollLife } from '../src/game/create';
import { choose, continueGame, currentChoices, getEvent, startGame } from '../src/game/engine';
import { PROJECT_EVENT_IDS } from '../src/game/events';
import { migrate } from '../src/game/save';
import type { GameState } from '../src/game/types';
import witnesses from './fixtures/reachability.json';
import { playToEnd } from './helpers';

/**
 * Every final-project event must actually be presented by the real engine from a new game,
 * using only legal choices — not merely appear in a candidate list. Fixtures are produced by
 * `FINDER=1 npx vitest run` (scripts/find-reachability.finder.ts) and reviewed before commit.
 */
const WITNESSES = witnesses as Record<string, { seed: number; choices: string[] }>;

function replay(seed: number, choices: string[], target: string): GameState {
  let state = startGame(rollLife(seed));
  let index = 0;
  for (let step = 0; step < 400; step += 1) {
    if (state.phase === 'play' && state.currentEventId === target && index === choices.length) return state;
    if (state.phase === 'ending' || state.phase === 'dead') break;
    if (state.phase === 'outcome') {
      state = continueGame(state);
      continue;
    }
    const id = choices[index];
    if (id === undefined) break;
    const next = choose(state, id);
    // A disabled or unknown choice returns the same object: the path would not be legal.
    expect(next, `step ${index}: "${id}" at ${state.currentEventId}`).not.toBe(state);
    expect(next.phase).toBe('outcome');
    state = next;
    index += 1;
  }
  throw new Error(`${target} was not presented (stopped at ${state.currentEventId}, phase ${state.phase})`);
}

describe('Event reachability', () => {
  it('has a witness for every final-project event', () => {
    expect(Object.keys(WITNESSES).sort()).toEqual([...PROJECT_EVENT_IDS].sort());
  });

  for (const target of PROJECT_EVENT_IDS) {
    it(`${target} is presented through legal play and the game continues to an ending`, () => {
      const witness = WITNESSES[target]!;
      const state = replay(witness.seed, witness.choices, target);
      expect(state.currentEventId).toBe(target);

      // The save round-trips at this point.
      const roundTrip = migrate(JSON.parse(JSON.stringify(state)));
      expect('error' in roundTrip ? roundTrip.error : roundTrip.state).toEqual(state);

      // Every enabled choice resolves; the first one is taken and play continues to an ending.
      const choices = currentChoices(state).filter((choice) => !choice.disabled?.(state));
      expect(choices.length).toBeGreaterThan(0);
      for (const choice of choices) {
        const after = choose(state, choice.id);
        expect(after.phase, `${target}/${choice.id}`).toBe('outcome');
        expect(after.outcome?.title).toBe(getEvent(target).title);
      }
      const end = playToEnd(choose(state, choices[0]!.id));
      expect(['ending', 'dead']).toContain(end.phase);
    });
  }
});
