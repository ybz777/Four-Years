import { describe, expect, it } from 'vitest';
import { rollLife } from '../src/game/create';
import { choose, continueGame, currentChoices, getEvent, startGame } from '../src/game/engine';
import type { Outcome } from '../src/game/events/types';
import { migrate } from '../src/game/save';
import baselineOutcomes from './fixtures/baseline-outcomes.json';
import { plain, FATAL_CHOICES, neutralRng, playToEnd } from './helpers';

interface BaselineRecord {
  eventId: string;
  state: unknown;
  choices: Record<string, { disabled: boolean; outcome: Record<string, unknown> }>;
}

/**
 * Generated at the starting commit: real game states and every choice's non-narrative outcome
 * (effects, relationships, flags, queue, job, …) resolved with a neutral RNG. Narrative text is
 * excluded so wording can be revised; gameplay effects must stay the same.
 */
const BASELINE = baselineOutcomes as unknown as { records: BaselineRecord[] };

/** Intentional, documented changes to existing gameplay. */
const REVISED_EVENTS = new Set(['scholarship']); // Substantially revised (Scholarship Opportunity).

function strip(outcome: Outcome) {
  const { text: _t, memory: _m, tone: _tone, highlight: _h, fatal, rel, friendship: _f, ...rest } = outcome;
  return JSON.parse(JSON.stringify({ ...rest, rel: rel?.map(({ memory: _mem, ...r }) => r), fatal: fatal ? fatal.reason : undefined }));
}

describe('Existing gameplay is preserved', () => {
  it(`every recorded baseline choice keeps its gameplay effects (${BASELINE.records.length} decision points)`, () => {
    let compared = 0;
    for (const record of BASELINE.records) {
      if (REVISED_EVENTS.has(record.eventId)) continue;
      const migrated = migrate(record.state);
      if ('error' in migrated) throw new Error(migrated.error);
      const state = migrated.state;
      const current = new Map(getEvent(record.eventId).choices(state).map((choice) => [choice.id, choice]));
      for (const [id, baseline] of Object.entries(record.choices)) {
        const choice = current.get(id);
        expect(choice, `${record.eventId}/${id} still exists`).toBeDefined();
        expect(Boolean(choice!.disabled?.(state)), `${record.eventId}/${id} disabled`).toBe(baseline.disabled);
        const outcome = strip(choice!.resolve({ state: structuredClone(state), rng: neutralRng }));
        const expected = structuredClone(baseline.outcome);
        // Intentional change: drinking at 20 or younger is now followed by the Underage Party Incident.
        if (record.eventId === 'party' && id === 'drink' && state.time.age <= 20 && !state.seen.includes('underage-party-incident')) {
          (expected.queue as string[]).push('underage-party-incident');
        }
        expect(plain(outcome), `${record.eventId}/${id}`).toEqual(JSON.parse(JSON.stringify(expected)));
        compared += 1;
      }
    }
    expect(compared).toBeGreaterThan(300);
  });

  it('full runs still progress through four years to an ending', () => {
    const kinds = new Map<string, number>();
    for (let seed = 1; seed <= 60; seed += 1) {
      const end = playToEnd(startGame(rollLife(seed)));
      expect(['ending', 'dead']).toContain(end.phase);
      expect(end.ending).not.toBeNull();
      kinds.set(end.ending!.kind, (kinds.get(end.ending!.kind) ?? 0) + 1);
    }
    // Same rotating policy as scripts/simulate.ts "steady": varied, non-wild choices.
    for (let seed = 61; seed <= 120; seed += 1) {
      let state = startGame(rollLife(seed));
      for (let step = 0; step < 250 && state.phase !== 'ending' && state.phase !== 'dead'; step += 1) {
        if (state.phase === 'outcome') {
          state = continueGame(state);
          continue;
        }
        const pool = currentChoices(state).filter((c) => !c.disabled?.(state) && !c.wild && !FATAL_CHOICES.has(c.id));
        state = choose(state, (pool[(seed + step) % pool.length] ?? currentChoices(state)[0]!).id);
      }
      expect(['ending', 'dead']).toContain(state.phase);
      kinds.set(state.ending!.kind, (kinds.get(state.ending!.kind) ?? 0) + 1);
    }
    expect(kinds.size).toBeGreaterThanOrEqual(3);
  });
});
