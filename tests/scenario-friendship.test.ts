import { describe, expect, it } from 'vitest';
import { CALENDAR } from '../src/game/calendar';
import { applyRelations } from '../src/game/effects';
import { candidateEvents, continueGame, currentChoices, getEvent } from '../src/game/engine';
import { RECONCILE_DELAY_BEATS } from '../src/game/friendship';
import { meetsPrerequisites } from '../src/game/prereq';
import type { GameState } from '../src/game/types';
import { plain, candidateIds, firstSafeChoice, mustChoose, playToEnd, stateAt } from './helpers';

const SEED = 9001;
const ACTIVE_ONLY = ['friend-crashout', 'friendship-conflict', 'friend-support', 'quad-light', 'rain-friend'];

function conflictAtSeptember(): GameState {
  return stateAt(SEED, 9, (s) => {
    s.cast.friend.status = 'active';
    s.cast.friend.affection = 30;
    s.cast.friend.trust = 8;
    s.cast.friend.known = true;
    s.currentEventId = 'friendship-conflict';
  });
}

describe('Test 3 — Friendship termination and reconciliation', () => {
  it('starts in Year 2 fall September at beat 9 with the conflict eligible', () => {
    const start = conflictAtSeptember();
    expect(plain(start.time)).toMatchObject({ year: 2, term: 'fall', label: 'September' });
    expect(meetsPrerequisites(getEvent('friendship-conflict'), start)).toBe(true);
  });

  it('"Cut them off" ends the friendship; reconciliation opens exactly three beats later', () => {
    const ended = mustChoose(conflictAtSeptember(), 'cut-off');
    expect(ended.cast.friend.affection).toBe(-5);
    expect(ended.cast.friend.trust).toBe(-12);
    expect(ended.cast.friend.status).toBe('ended');
    expect(ended.flags.friendEndedBeat).toBe(9);

    const reconcile = getEvent('friend-reconcile');
    let state = continueGame(ended);
    const seenBeats: string[] = [];
    while (state.beatIndex < 12) {
      seenBeats.push(`${state.beatIndex}:${plain(state.time.label)}`);
      // Must not appear during the first two beats after termination.
      expect(meetsPrerequisites(reconcile, state)).toBe(false);
      expect(candidateIds(state)).not.toContain('friend-reconcile');
      for (const id of ACTIVE_ONLY) expect(candidateIds(state)).not.toContain(id);
      expect(state.cast.friend.status).toBe('ended');
      state = continueGame(mustChoose(state, firstSafeChoice(state)));
    }
    expect(seenBeats).toEqual(['10:Midterms', '11:Finals']);

    // Third beat: Year 2 spring February.
    expect(state.beatIndex).toBe(12);
    expect(plain(state.time)).toMatchObject({ year: 2, term: 'spring', label: 'February' });
    expect(state.cast.friend.affection).toBeGreaterThan(-30);
    expect(meetsPrerequisites(reconcile, state)).toBe(true);
    const atTwelve = structuredClone(state);
    atTwelve.queue = [];
    atTwelve.recent = [];
    expect(candidateIds(atTwelve)).toContain('friend-reconcile');
    for (const id of ACTIVE_ONLY) expect(candidateIds(atTwelve)).not.toContain(id);
  });

  it('disables friend-dependent choices in existing events after termination', () => {
    const ended = mustChoose(conflictAtSeptember(), 'cut-off');
    const home = structuredClone(ended);
    home.phase = 'play';
    home.currentEventId = 'getting-home';
    const friendChoice = currentChoices(home).find((choice) => choice.id === 'friend');
    expect(plain(friendChoice?.disabled?.(home))).toMatch(/not speaking/);
  });

  it('Reconnect restores the friendship; nothing else can', () => {
    const ended = mustChoose(conflictAtSeptember(), 'cut-off');
    const later = structuredClone(ended);
    later.phase = 'play';
    later.beatIndex = 12;
    later.currentEventId = 'friend-reconcile';
    const restored = mustChoose(later, 'reconnect');
    expect(restored.cast.friend).toMatchObject({ status: 'active', affection: 10, trust: 0 });
  });

  it('boundary: affection −39 stays active; −40 ends automatically and records the beat', () => {
    const state = stateAt(SEED, 14, (s) => {
      s.cast.friend.affection = -35;
    });
    applyRelations(state, [{ who: 'friend', affection: -4 }]);
    expect(state.cast.friend).toMatchObject({ affection: -39, status: 'active' });
    applyRelations(state, [{ who: 'friend', affection: -1 }]);
    expect(state.cast.friend).toMatchObject({ affection: -40, status: 'ended' });
    expect(state.flags.friendEndedBeat).toBe(14);
  });

  it('ordinary positive interactions do not restore an ended friendship', () => {
    const state = stateAt(SEED, 14, (s) => {
      s.cast.friend.affection = -35;
    });
    applyRelations(state, [{ who: 'friend', affection: -5 }]);
    expect(state.cast.friend.status).toBe('ended');
    applyRelations(state, [{ who: 'friend', affection: 10, trust: 10, memory: 'A nice afternoon.' }]);
    expect(state.cast.friend).toMatchObject({ affection: -40, status: 'ended' });
    // Automatic endings sit at or below −40, so reconciliation (> −30) never qualifies.
    state.beatIndex = 20;
    expect(meetsPrerequisites(getEvent('friend-reconcile'), state)).toBe(false);
  });

  it('a gradual decrease that stays above −40 does not end the friendship', () => {
    const crash = stateAt(SEED, 10, (s) => {
      s.cast.friend.affection = 30;
      s.cast.friend.trust = 8;
      s.currentEventId = 'friend-crashout';
    });
    const afterCrash = mustChoose(crash, 'negative');
    expect(afterCrash.cast.friend).toMatchObject({ affection: 12, trust: -4, status: 'active' });
    const conflict = structuredClone(afterCrash);
    conflict.phase = 'play';
    conflict.currentEventId = 'friendship-conflict';
    const defended = mustChoose(conflict, 'defend');
    expect(defended.cast.friend).toMatchObject({ affection: 2, status: 'active' });
    expect(defended.flags.friendEndedBeat).toBeUndefined();
  });

  it('candidateEvents exposes only the queue head when a follow-up is queued', () => {
    const state = conflictAtSeptember();
    state.queue = ['getting-home'];
    expect(candidateEvents(state).map((event) => event.id)).toEqual(['getting-home']);
  });

  it('a friendship ended in Year 4 spring February cannot be reconciled before the ending', () => {
    // Reconciliation still waits three beats. Beat 28 is the last February, and only two beats remain.
    expect(RECONCILE_DELAY_BEATS).toBe(3);
    expect(CALENDAR).toHaveLength(31);
    expect(plain(CALENDAR[28])).toMatchObject({ year: 4, term: 'spring', label: 'February', focus: 'life' });
    expect(plain(CALENDAR[29])).toMatchObject({ year: 4, term: 'spring', label: 'March', focus: 'midterm' });
    expect(plain(CALENDAR[30])).toMatchObject({ year: 4, term: 'spring', label: 'May', focus: 'finals' });

    const start = stateAt(SEED, 28, (s) => {
      s.cast.friend.status = 'active';
      s.cast.friend.affection = 30;
      s.cast.friend.trust = 8;
      s.cast.friend.known = true;
      s.currentEventId = 'friendship-conflict';
    });
    expect(plain(start.time)).toMatchObject({ year: 4, term: 'spring', label: 'February', age: 22 });
    expect(meetsPrerequisites(getEvent('friendship-conflict'), start)).toBe(true);

    const ended = mustChoose(start, 'cut-off');
    expect(ended.cast.friend).toMatchObject({ affection: -5, status: 'ended' });
    expect(ended.flags.friendEndedBeat).toBe(28);

    const reconcile = getEvent('friend-reconcile');
    for (const beat of [29, 30]) {
      const later = stateAt(SEED, beat, (s) => {
        s.cast.friend.status = 'ended';
        s.cast.friend.affection = -5;
        s.cast.friend.trust = ended.cast.friend.trust;
        s.flags.friendEndedBeat = 28;
      });
      expect(meetsPrerequisites(reconcile, later), `beat ${beat}`).toBe(false);
      expect(candidateIds(later)).not.toContain('friend-reconcile');
    }

    const end = playToEnd(ended);
    expect(['ending', 'dead']).toContain(end.phase);
    expect(end.seen).not.toContain('friend-reconcile');
    expect(end.cast.friend.status).toBe('ended');
  });
});
