import { describe, expect, it } from 'vitest';
import { backgroundById } from '../src/game/backgrounds';
import { CALENDAR } from '../src/game/calendar';
import { continueGame, getEvent } from '../src/game/engine';
import { JOBS } from '../src/game/jobs';
import { meetsPrerequisites } from '../src/game/prereq';
import type { GameState } from '../src/game/types';
import { plain, candidateIds, mustChoose, stateAt } from './helpers';

/**
 * Deterministic replay. Seed 1002 with the fixed choices below was run once against the real
 * engine to derive the intermediate events and money changes asserted here. If event content
 * changes the draw, this test fails loudly and the sequence must be re-derived, not loosened.
 */
const SEED = 1002;
const SCRIPT = [
  { beat: 2, label: 'Midterms', span: 4, event: 'lecture-nod', choice: 'notes', choiceMoney: 0 },
  { beat: 3, label: 'Finals', span: 5, event: 'finals-night', choice: 'sleep', choiceMoney: 0 },
] as const;
const EXPECTED_FINAL_BALANCE = 2572; // = 300 + 16 × 142 + 0 + 0

function start(): GameState {
  return stateAt(SEED, 1, (s) => {
    s.character.backgroundId = 'low';
    s.character.hasCar = false;
    s.job = null;
    s.money = 300;
    s.currentEventId = 'ordinary-week';
  });
}

describe('Test 2 — Moving Out', () => {
  it('uses the existing values: $220 pay, $78 living costs, so a net weekly gain of $142', () => {
    expect(JOBS.dining!.weekly).toBe(220);
    expect(backgroundById('low').weeklySpend).toBe(78);
    expect(backgroundById('low').allowance).toBe(0);
    expect(CALENDAR[2]!.span + CALENDAR[3]!.span + CALENDAR[4]!.span).toBe(16);
  });

  it('replays the dining-job scenario and reaches exactly $2,572 by Year 1 spring February', () => {
    const begin = start();
    expect(plain(begin.time)).toMatchObject({ year: 1, term: 'fall', label: 'September' });
    expect(begin.housing.kind).toBe('dorm');
    expect(meetsPrerequisites(getEvent('moving-out'), begin)).toBe(false);

    let state = mustChoose(begin, 'hire');
    expect(state.job?.id).toBe('dining');
    expect(state.money).toBe(300);

    for (const step of SCRIPT) {
      const before = state.money;
      state = continueGame(state);
      expect(state.beatIndex).toBe(step.beat);
      expect(plain(state.time.label)).toBe(step.label);
      expect(state.money - before).toBe(142 * step.span);
      expect(state.currentEventId).toBe(step.event);
      // Must not be offered during fall.
      expect(candidateIds(state)).not.toContain('moving-out');
      const pre = state.money;
      state = mustChoose(state, step.choice);
      expect(state.money - pre).toBe(step.choiceMoney);
    }

    const before = state.money;
    state = continueGame(state);
    expect(state.beatIndex).toBe(4);
    expect(plain(state.time)).toMatchObject({ year: 1, term: 'spring', label: 'February' });
    expect(state.money - before).toBe(142 * 7);
    expect(state.money).toBe(EXPECTED_FINAL_BALANCE);

    const fresh = structuredClone(state);
    fresh.queue = [];
    fresh.recent = [];
    expect(meetsPrerequisites(getEvent('moving-out'), fresh)).toBe(true);
    expect(candidateIds(fresh)).toContain('moving-out');
  });

  it('boundary: not offered at $1,499, offered at $1,500', () => {
    const at = (money: number) =>
      stateAt(SEED, 4, (s) => {
        s.housing.kind = 'dorm';
        s.money = money;
      });
    expect(candidateIds(at(1499))).not.toContain('moving-out');
    expect(candidateIds(at(1500))).toContain('moving-out');
  });

  it('is not offered after leaving the dorm or after it has been seen', () => {
    const moved = stateAt(SEED, 4, (s) => {
      s.housing.kind = 'apartment';
      s.money = 5000;
    });
    expect(candidateIds(moved)).not.toContain('moving-out');
    const seen = stateAt(SEED, 4, (s) => {
      s.housing.kind = 'dorm';
      s.money = 5000;
      s.seen.push('moving-out');
    });
    expect(candidateIds(seen)).not.toContain('moving-out');
  });
});
