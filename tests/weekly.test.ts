import { beforeEach, describe, expect, it } from 'vitest';
import { autoChoice } from '../src/game/auto';
import { CALENDAR } from '../src/game/calendar';
import { rollLife } from '../src/game/create';
import { applyWeeks } from '../src/game/economy';
import { choose, continueGame, currentChoices, liveWeek, startGame } from '../src/game/engine';
import { loadGameResult, migrate, saveGame, setSaveStorage } from '../src/game/save';
import type { CoreTraitId } from '../src/game/traits';
import type { GameState, LifeDraft, WeekPlan } from '../src/game/types';
import {
  blankPlan,
  currentTurn,
  normalizePlan,
  SLOTS,
  studyEffort,
  turnsFor,
  unavailable,
  WORK_SLOTS,
} from '../src/game/week';
import { autoPlanWeek } from '../src/game/weekAuto';
import { plain, FATAL_CHOICES, MemoryStorage, mustChoose } from './helpers';

function weeklyDraft(seed: number, core?: CoreTraitId): LifeDraft {
  const draft: LifeDraft = { ...rollLife(seed), pace: 'weekly' };
  if (core) draft.traitIds = [core, draft.traitIds[1], draft.traitIds[2]];
  return draft;
}

/** Plays the first event safely, then continues into the first planning week. */
function firstWeek(seed: number, core?: CoreTraitId): GameState {
  let state = startGame(weeklyDraft(seed, core));
  const choices = currentChoices(state).filter((choice) => !choice.disabled?.(state) && !FATAL_CHOICES.has(choice.id));
  state = mustChoose(state, choices[0]!.id);
  state = continueGame(state);
  if (state.phase !== 'week') throw new Error(`expected a planning week, got ${state.phase}`);
  return state;
}

function planOf(state: GameState, activity: WeekPlan['slots']['mon']['activity']): WeekPlan {
  const plan = blankPlan(state);
  for (const slot of SLOTS) if (plan.slots[slot.id].activity !== 'work') plan.slots[slot.id] = { activity };
  return plan;
}

/** Whole run: Auto plans every week and Auto decides every event. */
function autoRun(seed: number, core?: CoreTraitId): { state: GameState; turns: number } {
  let state = startGame(weeklyDraft(seed, core));
  let turns = 0;
  for (let step = 0; step < 1500; step += 1) {
    if (state.phase === 'ending' || state.phase === 'dead') return { state, turns };
    if (state.phase === 'week') {
      state = liveWeek(state, autoPlanWeek(state).plan);
      turns += 1;
    } else if (state.phase === 'outcome') state = continueGame(state);
    else state = choose(state, autoChoice(state) ?? currentChoices(state)[0]!.id);
  }
  throw new Error('run did not end');
}

describe('Weekly calendar', () => {
  it('turns every beat into playable weeks: about 129 turns over four years', () => {
    const turns = CALENDAR.map(turnsFor);
    const total = turns.reduce((sum, list) => sum + list.length, 0);
    expect(total).toBe(129);
    // Every week of every beat is lived exactly once (arrival beats keep their single passive week).
    CALENDAR.forEach((beat, index) => {
      const weeks = turns[index]!.reduce((sum, turn) => sum + turn.weeks, 0);
      expect(weeks, `beat ${index}`).toBe(beat.focus === 'arrival' ? 0 : beat.span);
    });
  });

  it('condenses summer into three four-week turns and winter break into one', () => {
    const summer = turnsFor(CALENDAR.find((beat) => beat.term === 'summer')!);
    expect(summer.map((turn) => turn.weeks)).toEqual([4, 4, 4]);
    expect(summer.every((turn) => !turn.inSession)).toBe(true);
    const february = turnsFor(CALENDAR.find((beat) => plain(beat.label) === 'February')!);
    expect(plain(february[0])).toMatchObject({ label: 'Winter break', weeks: 3, inSession: false });
    expect(february.slice(1).every((turn) => turn.inSession && turn.weeks === 1)).toBe(true);
  });
});

describe('Weekly pace engine', () => {
  it('classic stays the engine default, so existing pacing is untouched', () => {
    expect(startGame(rollLife(7)).pace).toBe('classic');
    const state = firstWeek(7);
    expect(state.pace).toBe('weekly');
    expect(plain(currentTurn(state)?.label)).toBe('Fall · Week 2');
  });

  it('lives the weeks before a beat, then presents that beat’s story event', () => {
    let state = firstWeek(11);
    const beat = state.beatIndex;
    const turns = state.week!.turns.length;
    const weeksBefore = state.weeksLived;
    for (let i = 0; i < turns; i += 1) {
      expect(state.phase).toBe('week');
      state = liveWeek(state, blankPlan(state));
    }
    expect(state.phase).toBe('play');
    expect(state.beatIndex).toBe(beat);
    expect(state.week).toBeNull();
    expect(state.weeksLived - weeksBefore).toBe(CALENDAR[beat]!.span);
    expect(currentChoices(state).length).toBeGreaterThan(0);
  });

  it('a week of free time costs exactly what the classic weekly economy costs', () => {
    const state = firstWeek(21);
    const classic = structuredClone(state);
    applyWeeks(classic, currentTurn(state)!.weeks);
    const after = liveWeek(state, blankPlan(state));
    expect(after.money).toBeCloseTo(classic.money, 6);
    expect(after.debt).toBe(classic.debt);
    expect(after.weeksLived).toBe(classic.weeksLived);
  });

  it('studying raises the term score and skipping it lowers it', () => {
    const state = firstWeek(31);
    const study = liveWeek(state, planOf(state, 'study'));
    const none = liveWeek(state, planOf(state, 'free'));
    expect(study.termScore).toBeGreaterThan(state.termScore);
    expect(none.termScore).toBeLessThan(state.termScore);
    expect(studyEffort(1)).toBe(0);
    expect(studyEffort(5)).toBeGreaterThan(studyEffort(2));
    expect(studyEffort(9)).toBe(studyEffort(5));
  });

  it('time costs energy: a week of studying drains it and a week of rest restores it', () => {
    const state = firstWeek(41);
    state.stats.energy = 50;
    const grind = liveWeek(state, planOf(state, 'study'));
    const rest = liveWeek(state, planOf(state, 'rest'));
    expect(grind.stats.energy).toBeLessThan(50);
    expect(rest.stats.energy).toBeGreaterThan(55);
  });

  it('job shifts are fixed slots and cannot be replaced', () => {
    const state = firstWeek(51);
    state.job = { id: 'dining', title: 'Dining hall worker', weekly: 220, stress: 4, skill: 1.2, load: 'heavy' };
    const plan = planOf(state, 'party');
    for (const id of WORK_SLOTS.heavy) plan.slots[id] = { activity: 'party' };
    const fixed = normalizePlan(state, plan);
    for (const id of WORK_SLOTS.heavy) expect(fixed.slots[id].activity).toBe('work');
    // Going out only happens on party nights; other evenings fall back to free time.
    expect(fixed.slots.tue.activity).toBe('free');
    expect(fixed.slots.fri.activity).toBe('party');
  });

  it('people with their own plans cannot be booked, and an ended friend is never available', () => {
    const state = firstWeek(61);
    state.cast.friend.status = 'ended';
    for (const slot of SLOTS) expect(plain(unavailable(state, 'friend', slot))).toContain('not speaking');
    const plan = planOf(state, 'free');
    plan.slots.mon = { activity: 'hangout', with: 'friend' };
    expect(normalizePlan(state, plan).slots.mon.activity).toBe('free');
    const mentorWeekend = SLOTS.find((slot) => slot.weekend)!;
    expect(plain(unavailable(state, 'mentor', mentorWeekend))).toContain('weekdays');
  });

  it('spending time with someone raises affection; neglect lets a friendship fade', () => {
    let together = firstWeek(71);
    let apart = structuredClone(together);
    const start = together.cast.friend.affection;
    for (let i = 0; i < 4 && together.phase === 'week'; i += 1) {
      const plan = planOf(together, 'free');
      const free = SLOTS.filter((slot) => !unavailable(together, 'friend', slot) && plan.slots[slot.id].activity !== 'work');
      for (const slot of free.slice(0, 2)) plan.slots[slot.id] = { activity: 'hangout', with: 'friend' };
      together = liveWeek(together, plan);
      apart = liveWeek(apart, planOf(apart, 'free'));
    }
    expect(together.cast.friend.affection).toBeGreaterThan(start);
    expect(apart.cast.friend.affection).toBeLessThanOrEqual(start);
  });

  it('is deterministic: the same seed and plans give the same life', () => {
    const a = autoRun(81).state;
    const b = autoRun(81).state;
    expect(a).toEqual(b);
  });

  it('manual and Auto share one code path: living Auto’s plan by hand gives the same state', () => {
    const state = firstWeek(91);
    const decision = autoPlanWeek(state);
    const viaAuto = liveWeek(state, autoPlanWeek(state).plan);
    const viaManual = liveWeek(state, structuredClone(decision.plan));
    expect(viaManual).toEqual(viaAuto);
  });
});

describe('Weekly pace under Auto Simulation', () => {
  const seeds = Array.from({ length: 8 }, (_, i) => 500 + i * 13);

  it('whole runs finish with sane stats', () => {
    for (const seed of seeds) {
      const { state, turns } = autoRun(seed);
      expect(['ending', 'dead']).toContain(state.phase);
      expect(state.ending).not.toBeNull();
      if (state.phase === 'ending') expect(turns).toBeGreaterThan(110);
      for (const [key, value] of Object.entries(state.stats)) {
        expect(Number.isFinite(value), key).toBe(true);
        expect(value, key).toBeGreaterThanOrEqual(0);
        expect(value, key).toBeLessThanOrEqual(100);
      }
      expect(Number.isFinite(state.money)).toBe(true);
    }
  });

  it('personality shapes the week: Disciplined studies most, Impulsive goes out most, Introverted least', () => {
    const slots = (core: CoreTraitId) => {
      const totals = { study: 0, party: 0 };
      for (const seed of seeds) {
        const life = autoRun(seed, core).state.life.totals;
        totals.study += life.study ?? 0;
        totals.party += life.party ?? 0;
      }
      return totals;
    };
    const disciplined = slots('disciplined');
    const impulsive = slots('impulsive');
    const introverted = slots('introverted');
    const ambitious = slots('ambitious');
    expect(disciplined.study).toBeGreaterThan(impulsive.study);
    expect(disciplined.study).toBeGreaterThan(introverted.study);
    expect(impulsive.party).toBeGreaterThan(introverted.party);
    expect(impulsive.party).toBeGreaterThan(ambitious.party);
    expect(introverted.party).toBe(0);
  });
});

describe('Weekly saves', () => {
  let store: MemoryStorage;
  beforeEach(() => {
    store = new MemoryStorage();
    setSaveStorage(store);
  });

  it('a save in the middle of a planning week round-trips and keeps playing', () => {
    const state = liveWeek(firstWeek(101), planOf(firstWeek(101), 'study'));
    saveGame(state);
    const loaded = loadGameResult();
    expect(loaded.status).toBe('loaded');
    if (loaded.status !== 'loaded') return;
    expect(loaded.migratedFrom).toBeNull();
    expect(loaded.state).toEqual(state);
    expect(liveWeek(loaded.state, blankPlan(loaded.state))).toEqual(liveWeek(state, blankPlan(state)));
    setSaveStorage(null);
  });

  it('rejects a v3 save that claims a planning week without its schedule', () => {
    const broken = structuredClone(firstWeek(111)) as unknown as Record<string, unknown>;
    broken.week = null;
    const result = migrate(broken);
    expect('error' in result).toBe(true);
    setSaveStorage(null);
  });

  it('the installed storage replaces localStorage', () => {
    saveGame(firstWeek(121));
    expect(store.getItem('four-years-save-v1')).toBeTruthy();
    setSaveStorage(null);
  });
});
