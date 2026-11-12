import { describe, expect, it } from 'vitest';
import { EVENTS, PROJECT_EVENT_IDS } from '../src/game/events';
import { ev } from '../src/game/events/helpers';
import { ceremonyEvent, crossroadsEvent } from '../src/game/finale';
import { FLAG_KEYS } from '../src/game/prereq';
import { neutralRng, stateAt } from './helpers';
import { strictState, validatePrerequisites } from './validate';

const ALL = [...EVENTS, ceremonyEvent, crossroadsEvent];
const fresh = () => stateAt(31337, 9);

describe('Prerequisite validation', () => {
  it('every new event declares its prerequisites as data', () => {
    for (const id of PROJECT_EVENT_IDS) {
      const event = EVENTS.find((item) => item.id === id);
      expect(event, id).toBeDefined();
      expect(event!.requires?.length || event!.maxAge !== undefined, id).toBeTruthy();
      expect(event!.when, `${id} should not hide prerequisites in code`).toBeUndefined();
    }
  });

  it('every state field and flag referenced by a prerequisite exists', () => {
    expect(validatePrerequisites(ALL, fresh())).toEqual([]);
  });

  it('catches an invalid reference (deliberately broken fixture)', () => {
    const broken = ev({
      id: 'broken-fixture',
      title: 'Broken',
      weight: 1,
      categories: ['social'],
      requires: [
        { path: 'cast.friend.stauts', op: '==', value: 'active' },
        { path: 'flags.notAFlag', op: '!=', value: true },
        { anyOf: [{ path: 'money', op: '>', value: { ref: 'stats.mony' } }] },
      ],
      location: 'quad',
      narration: () => '',
      choices: () => [],
    });
    expect(validatePrerequisites([broken], fresh())).toEqual([
      'broken-fixture: unknown state field "cast.friend.stauts"',
      'broken-fixture: unregistered flag "flags.notAFlag"',
      'broken-fixture: unknown state field "stats.mony"',
    ]);
  });

  it('existing `when` conditions read only real fields', () => {
    for (const year of [1, 2, 3, 4]) {
      const state = stateAt(31337, (year - 1) * 8 + 1);
      for (const event of ALL) {
        if (event.when) expect(() => event.when!(strictState(state)), event.id).not.toThrow();
      }
    }
  });

  it('the strict-state check itself catches a misspelled field', () => {
    expect(() => (strictState(fresh()).stats as unknown as Record<string, number>).stres).toThrow(/stats.stres/);
  });

  it('every flag written by a choice outcome is registered', () => {
    const flags = new Set<string>(FLAG_KEYS);
    for (const beat of [1, 4, 9, 12, 17, 25, 28]) {
      const state = stateAt(31337, beat, (s) => {
        s.job = { id: 'dining', title: 'Dining hall worker', weekly: 220, stress: 4, skill: 1.2, load: 'heavy' };
      });
      for (const event of ALL) {
        for (const choice of event.choices(state)) {
          const outcome = choice.resolve({ state: structuredClone(state), rng: neutralRng });
          for (const key of Object.keys(outcome.flags ?? {})) expect(flags.has(key), `${event.id}/${choice.id}: ${key}`).toBe(true);
        }
      }
    }
  });
});
