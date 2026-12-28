import { describe, expect, it } from 'vitest';
import { autoChoice } from '../src/game/auto';
import { rollLife } from '../src/game/create';
import { DAILY_EVENTS, isDailyEvent } from '../src/game/daily/events';
import { backgroundPlan } from '../src/game/daily/loop';
import { absences, termKey } from '../src/game/daily/state';
import { adoptLifePace, choose, continueGame, currentChoices, getEvent, startGame } from '../src/game/engine';
import { JOBS } from '../src/game/jobs';
import { contacts, meetSomeone } from '../src/game/npc/world';
import { restoreRng } from '../src/game/rng';
import { migrate } from '../src/game/save';
import type { GameState } from '../src/game/types';
import { en } from '../src/i18n/text';
import { firstSafeChoice, mustChoose } from './helpers';

function firstDaily(seed: number): GameState {
  const state = startGame({ ...rollLife(seed), pace: 'life' });
  return continueGame(mustChoose(state, firstSafeChoice(state)));
}

function stage(state: GameState, id: string, npc?: string): GameState {
  const next = structuredClone(state);
  next.currentEventId = id;
  next.daily!.scene = { variant: 0, span: 1, carried: [], ...(npc ? { npc } : {}) };
  return next;
}

function step(state: GameState, pick: (s: GameState) => string = firstSafeChoice): GameState {
  return state.phase === 'outcome' ? continueGame(state) : mustChoose(state, pick(state));
}

function reload(state: GameState): GameState {
  const result = migrate(JSON.parse(JSON.stringify(state)));
  if ('error' in result) throw new Error(result.error);
  return result.state;
}

describe('Daily life loop', () => {
  it('lives one week through a single choice', () => {
    const state = firstDaily(7);
    expect(state.phase).toBe('play');
    expect(isDailyEvent(state.currentEventId)).toBe(true);
    let after = mustChoose(state, firstSafeChoice(state));
    while (after.daily?.scene?.next) {
      const follow = continueGame(after);
      expect(follow.weeksLived).toBe(state.weeksLived);
      after = mustChoose(follow, firstSafeChoice(follow));
    }
    expect(after.weeksLived).toBe(state.weeksLived + 1);
    expect(after.outcome!.deltas.length).toBeGreaterThan(0);
    const next = continueGame(after);
    expect(next.phase).toBe('play');
    expect(isDailyEvent(next.currentEventId)).toBe(true);
    expect(next.currentEventId).not.toBe(state.currentEventId);
  });

  it('every daily event offers two to four choices and resolves cleanly', () => {
    const base = firstDaily(12);
    const npc = meetSomeone(base, restoreRng(5), 'class', true)!;
    for (const event of DAILY_EVENTS) {
      for (let v = 0; v < (event.variants ?? 1); v += 1) {
        const s = stage(base, event.id, npc.id);
        s.daily!.scene!.variant = v;
        expect(en(event.narration(s)).length, event.id).toBeGreaterThan(10);
        event.speaker?.(s);
        const choices = event.choices(s);
        expect(choices.length, event.id).toBeGreaterThanOrEqual(2);
        const roomy = event.id === 'daily-career-fair' || event.id === 'daily-career-interview';
        expect(choices.length, event.id).toBeLessThanOrEqual(roomy ? 6 : 4);
        for (const choice of choices) {
          if (choice.disabled?.(s)) continue;
          const after = mustChoose(s, choice.id);
          expect(en(after.outcome!.text).length, `${event.id}.${choice.id}`).toBeGreaterThan(5);
        }
      }
    }
  });

  it('skipping class costs grades and repeated absences bring the professor', () => {
    const s = stage(firstDaily(3), 'daily-late');
    const skipped = mustChoose(s, 'skip');
    const attended = mustChoose(s, 'rush');
    expect(skipped.termScore).toBeLessThan(attended.termScore);
    expect(absences(skipped)).toBe(1);
    expect(skipped.outcome!.deltas.map(en)).toContain('Absences 1');

    const later = continueGame(skipped);
    later.daily!.absences = 3;
    later.daily!.absenceTerm = termKey(later);
    const absence = DAILY_EVENTS.find((e) => e.id === 'daily-absence')!;
    expect(absence.odds(later)).toBeGreaterThan(5);
    const fixed = mustChoose(stage(later, 'daily-absence'), 'promise');
    expect(absences(fixed)).toBe(0);
  });

  it('the same choice can turn out differently', () => {
    const s = stage(firstDaily(4), 'daily-late');
    const texts = new Set<string>();
    for (let i = 1; i < 30; i += 1) {
      const copy = structuredClone(s);
      copy.daily!.rng = i * 7919;
      texts.add(en(mustChoose(copy, 'skip').outcome!.text).replace(/\d+/g, '#'));
    }
    expect(texts.size).toBeGreaterThan(1);
  });

  it('a party leads to a second decision in the same week', () => {
    const s = stage(firstDaily(8), 'daily-party', 'cast:roommate');
    const after = mustChoose(s, 'go');
    expect(after.weeksLived).toBe(s.weeksLived);
    const night = continueGame(reload(after));
    expect(night.currentEventId).toBe('daily-party-night');
    const done = mustChoose(night, 'leave');
    expect(done.weeksLived).toBe(s.weeksLived + 1);
    expect(done.life.totals.party).toBe(1);
  });

  it('meeting someone adds a phone contact and raises the bond', () => {
    const s = firstDaily(9);
    const npc = meetSomeone(s, restoreRng(3), 'class', false)!;
    const after = mustChoose(stage(s, 'daily-meet', npc.id), 'chat');
    const met = after.world.npcs[npc.id]!;
    expect(met.bond.contact).toBe(true);
    expect(met.bond.affection).toBeGreaterThan(npc.bond.affection);
    expect(after.phone.threads.some((th) => th.members[0] === npc.id)).toBe(true);
  });

  it('an invitation accepted on the phone is kept in the background week', () => {
    const s = stage(firstDaily(10), 'daily-evening');
    const npc = meetSomeone(s, restoreRng(4), 'club', true)!;
    s.phone.invites.unshift({ id: 999, npc: npc.id, week: s.weeksLived, slot: 'fri', what: 'coffee', status: 'accepted' });
    const after = mustChoose(s, 'hobby');
    expect(after.world.npcs[npc.id]!.memories.some((m) => m.kind === 'kept')).toBe(true);
  });

  it('overwork and job shifts take time away from the week', () => {
    const s = firstDaily(11);
    s.job = { ...JOBS.dining! };
    const plan = backgroundPlan(s, [{ focus: ['shift', 'shift'] }], restoreRng(1));
    const acts = Object.values(plan.slots).map((slot) => slot.activity);
    expect(acts.filter((a) => a === 'work')).toHaveLength(3);
    expect(acts.filter((a) => a === 'shift')).toHaveLength(2);
    const after = mustChoose(stage(s, 'daily-shift'), 'cover');
    expect(after.daily!.overwork).toBe(1);
  });

  it('a full life finishes without ever opening the planner', () => {
    let s = startGame({ ...rollLife(21), pace: 'life' });
    let dailyCount = 0;
    let storyCount = 0;
    for (let i = 0; i < 1000 && s.phase !== 'ending' && s.phase !== 'dead'; i += 1) {
      expect(s.phase).not.toBe('week');
      if (s.phase === 'play') {
        if (isDailyEvent(s.currentEventId)) dailyCount += 1;
        else storyCount += 1;
        expect(getEvent(s.currentEventId)).toBeTruthy();
      }
      s = step(s, (st) => autoChoice(st) ?? currentChoices(st)[0]!.id);
    }
    expect(s.ending).not.toBeNull();
    expect(dailyCount).toBeGreaterThan(50);
    expect(dailyCount).toBeLessThan(110);
    expect(storyCount).toBeGreaterThan(25);
    expect(s.terms.length).toBe(8);
    expect(contacts(s).some((n) => !n.cast)).toBe(true);
  });

  it('progress and relationships survive a save and reload', () => {
    let s = firstDaily(15);
    for (let i = 0; i < 16; i += 1) s = step(s);
    const loaded = reload(s);
    expect(loaded).toEqual(JSON.parse(JSON.stringify(s)));
    expect(step(loaded)).toEqual(step(s));
  });

  it('an old weekly-planner save continues on the daily loop', () => {
    const start = startGame({ ...rollLife(16), pace: 'weekly' });
    const old = continueGame(mustChoose(start, firstSafeChoice(start)));
    expect(old.phase).toBe('week');
    const moved = adoptLifePace(reload(old));
    expect(moved.pace).toBe('life');
    expect(moved.phase).toBe('play');
    expect(isDailyEvent(moved.currentEventId)).toBe(true);
    expect(moved.money).toBe(old.money);
    expect(moved.weeksLived).toBe(old.weeksLived);
    expect(moved.cast).toEqual(old.cast);
    expect(choose(moved, firstSafeChoice(moved)).phase).toBe('outcome');
    const classic = startGame(rollLife(16));
    expect(adoptLifePace(classic)).toBe(classic);
  });
});
