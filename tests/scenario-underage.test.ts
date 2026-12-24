import { describe, expect, it } from 'vitest';
import { continueGame, getEvent } from '../src/game/engine';
import { underagePartyIncident } from '../src/game/events/social';
import { meetsPrerequisites } from '../src/game/prereq';
import { plain, mustChoose, stateAt } from './helpers';

const INCIDENT = 'underage-party-incident';
const SEED = 4242;

describe('Test 1 — Underage Party Incident', () => {
  it('uses the real calendar: beat 4 is Year 1 spring February (age 19), beat 12 is age 20, beat 20 is age 21', () => {
    expect(plain(stateAt(SEED, 4).time)).toMatchObject({ year: 1, term: 'spring', label: 'February', age: 19 });
    expect(plain(stateAt(SEED, 12).time)).toMatchObject({ year: 2, term: 'spring', label: 'February', age: 20 });
    expect(plain(stateAt(SEED, 20).time)).toMatchObject({ year: 3, term: 'spring', label: 'February', age: 21 });
  });

  it("checks the event's own prerequisite at ages 19, 20, and 21", () => {
    expect(getEvent(INCIDENT)).toBe(underagePartyIncident);
    expect(meetsPrerequisites(underagePartyIncident, stateAt(SEED, 4))).toBe(true);
    expect(meetsPrerequisites(underagePartyIncident, stateAt(SEED, 12))).toBe(true);
    expect(meetsPrerequisites(underagePartyIncident, stateAt(SEED, 20))).toBe(false);
  });

  it('age 19: Drink → Getting Home → Underage Party Incident', () => {
    const start = stateAt(SEED, 4, (s) => {
      s.currentEventId = 'party';
    });
    const drank = mustChoose(start, 'drink');
    expect(drank.queue).toEqual(['getting-home', INCIDENT]);

    const home = continueGame(drank);
    expect(home.beatIndex).toBe(5);
    expect(home.currentEventId).toBe('getting-home');

    const incident = continueGame(mustChoose(home, 'walk'));
    expect(incident.beatIndex).toBe(6);
    expect(incident.time.age).toBe(19);
    expect(incident.currentEventId).toBe(INCIDENT);
    expect(incident.seen).toContain(INCIDENT);

    // The game continues: owning it records a conduct warning.
    const owned = mustChoose(incident, 'cooperate');
    expect(owned.flags.conductWarning).toBe(true);
    expect(continueGame(owned).phase).toBe('play');
  });

  it('age 21: the same choice queues only Getting Home and the incident never appears', () => {
    const start = stateAt(SEED, 20, (s) => {
      s.currentEventId = 'party';
    });
    const drank = mustChoose(start, 'drink');
    expect(drank.queue).toEqual(['getting-home']);
    const home = continueGame(drank);
    expect(home.currentEventId).toBe('getting-home');
    const after = continueGame(mustChoose(home, 'walk'));
    expect(after.currentEventId).not.toBe(INCIDENT);
    expect(after.queue).not.toContain(INCIDENT);
  });

  it('does not repeat after it has occurred (age 20 party later)', () => {
    const start = stateAt(SEED, 4, (s) => {
      s.currentEventId = 'party';
    });
    const incident = continueGame(mustChoose(continueGame(mustChoose(start, 'drink')), 'walk'));
    expect(incident.currentEventId).toBe(INCIDENT);
    const later = structuredClone(incident);
    const again = stateAt(SEED, 12, (s) => {
      s.seen = later.seen;
      s.currentEventId = 'party';
    });
    expect(mustChoose(again, 'drink').queue).toEqual(['getting-home']);
  });
});
