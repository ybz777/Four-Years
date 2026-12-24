import { describe, expect, it } from 'vitest';
import { CALENDAR, toTime } from '../src/game/calendar';
import { applyWeeks } from '../src/game/economy';
import { choose, continueGame, currentChoices, getEvent } from '../src/game/engine';
import { assess } from '../src/game/finale';
import {
  expenseCost,
  internshipNegotiationChance,
  jobOfferNegotiationChance,
  scholarshipChance,
  splitAward,
  talkOutChance,
} from '../src/game/formulas';
import { JOBS } from '../src/game/jobs';
import { meetsPrerequisites } from '../src/game/prereq';
import { makeRng } from '../src/game/rng';
import type { GameState, TraitId } from '../src/game/types';
import { plain, fixedRng, mustChoose, stateAt } from './helpers';

const SEED = 2024;
const withTraits = (traits: TraitId[], edit?: (s: GameState) => void) =>
  stateAt(SEED, 9, (s) => {
    s.character.traitIds = traits;
    edit?.(s);
  });

describe('Planned probability formulas', () => {
  it('Talk your way out: 0.40 base, Impulsive −0.15, Charming +0.15, Disciplined +0.10', () => {
    expect(talkOutChance(withTraits(['night-owl', 'blunt', 'optimistic']))).toBeCloseTo(0.4, 9);
    expect(talkOutChance(withTraits(['impulsive', 'blunt', 'optimistic']))).toBeCloseTo(0.25, 9);
    expect(talkOutChance(withTraits(['ambitious', 'charming', 'optimistic']))).toBeCloseTo(0.55, 9);
    expect(talkOutChance(withTraits(['disciplined', 'charming', 'optimistic']))).toBeCloseTo(0.65, 9);
  });

  it('Scholarship chance matches the reference table', () => {
    const at = (gpa: number, recommendations: number) => withTraits(['night-owl', 'blunt', 'optimistic'], (s) => {
      s.gpa = gpa;
      s.recommendations = recommendations;
    });
    expect(scholarshipChance(at(3.0, 0), false)).toBeCloseTo(0.35, 9);
    expect(scholarshipChance(at(3.5, 1), false)).toBeCloseTo(0.6, 9);
    expect(scholarshipChance(at(3.5, 1), true)).toBeCloseTo(0.75, 9);
    expect(scholarshipChance(at(4.0, 2), true)).toBeCloseTo(0.85, 9); // capped from 1.00
    expect(scholarshipChance(at(4.0, 9), false)).toBeCloseTo(0.85, 9); // recommendations count at most 2
  });

  it('Scholarship roll: 0.349 succeeds and 0.350 fails at chance 0.35; the award pays debt first', () => {
    const state = withTraits(['night-owl', 'blunt', 'optimistic'], (s) => {
      s.gpa = 3.0;
      s.recommendations = 0;
      s.character.backgroundId = 'lower-middle';
      s.debt = 1000;
      s.money = 50;
    });
    const essay = getEvent('scholarship').choices(state).find((c) => c.id === 'essay')!;
    const win = essay.resolve({ state, rng: fixedRng(0.349) });
    const lose = essay.resolve({ state, rng: fixedRng(0.35) });
    expect(win.effects).toMatchObject({ debt: -1000, money: 1200 });
    expect(lose.effects?.money).toBeUndefined();
    expect(splitAward(5000, 800)).toEqual({ debt: -800, money: 0 });
    expect(splitAward(0, 4500)).toEqual({ debt: -0, money: 4500 });
  });

  it('skipping the scholarship does not promise that it returns, because the event occurs once', () => {
    const event = getEvent('scholarship');
    expect(event.once).toBe(true);
    const state = withTraits(['night-owl', 'blunt', 'optimistic'], (s) => {
      s.gpa = 3.2;
      s.currentEventId = 'scholarship';
    });
    const skip = event.choices(state).find((choice) => choice.id === 'skip')!;
    expect(plain(skip.label)).toBe('Do not apply');
    const text = skip.resolve({ state, rng: makeRng(1) }).text;
    expect(text).not.toMatch(/again|next year|this year/i);
    const after = mustChoose(state, 'skip');
    expect(after.phase).toBe('outcome');
    expect(after.queue).not.toContain('scholarship');
  });

  it('Internship negotiation: 0.50 base, 0.80 for Ambitious with two projects', () => {
    expect(internshipNegotiationChance(withTraits(['night-owl', 'blunt', 'optimistic']))).toBeCloseTo(0.5, 9);
    expect(internshipNegotiationChance(withTraits(['ambitious', 'blunt', 'optimistic'], (s) => { s.projects = 2; }))).toBeCloseTo(0.8, 9);
  });

  it('Job offer negotiation: 0.45 base, 0.85 cap (from 0.90) with Ambitious, three interviews, an internship', () => {
    expect(jobOfferNegotiationChance(withTraits(['night-owl', 'blunt', 'optimistic']))).toBeCloseTo(0.45, 9);
    const strong = withTraits(['ambitious', 'blunt', 'optimistic'], (s) => {
      s.interviews = 3;
      s.internships = [{ title: 'Intern', org: 'Helioform', paid: true, year: 3 }];
    });
    expect(jobOfferNegotiationChance(strong)).toBeCloseTo(0.85, 9);
  });

  it('Unexpected Expense costs $680 with a car and $260 without', () => {
    expect(expenseCost(withTraits(['night-owl'], (s) => { s.character.hasCar = true; }))).toBe(680);
    expect(expenseCost(withTraits(['night-owl'], (s) => { s.character.hasCar = false; }))).toBe(260);
  });
});

describe('Moving Out rent plans', () => {
  function yearTwoWith(plan: 'shared' | 'solo' | 'dorm'): GameState {
    // Year 1 summer (beat 7) → Year 2 move-in (beat 8), where the housing switch happens.
    const summer = stateAt(SEED, 7, (s) => {
      s.character.backgroundId = 'low';
      s.housing.kind = 'dorm';
      s.flags.housingPlan = plan;
      s.job = JOBS.dining!;
      s.money = 5000;
      s.phase = 'outcome';
    });
    return continueGame(summer);
  }

  it('shared: $780/month, so one week with the dining job changes money by exactly 142 − 195 = −53', () => {
    const state = yearTwoWith('shared');
    expect(state.beatIndex).toBe(8);
    expect(state.housing).toMatchObject({ kind: 'apartment', rent: 780 });
    const before = state.money;
    applyWeeks(state, 1);
    expect(state.money - before).toBeCloseTo(-53, 9);
  });

  it('solo: $1,160/month, so −148 per week', () => {
    const state = yearTwoWith('solo');
    expect(state.housing).toMatchObject({ kind: 'apartment', rent: 1160 });
    const before = state.money;
    applyWeeks(state, 1);
    expect(state.money - before).toBeCloseTo(-148, 9);
  });

  it('dorm: stays in the dorm for Year 2 and moves out at Year 3', () => {
    const year2 = yearTwoWith('dorm');
    expect(year2.housing.kind).toBe('dorm');
    const summer2 = structuredClone(year2);
    summer2.beatIndex = 15;
    summer2.time = toTime(CALENDAR[15]!);
    summer2.phase = 'outcome';
    const year3 = continueGame(summer2);
    expect(year3.beatIndex).toBe(16);
    expect(year3.housing.kind).toBe('apartment');
  });
});

describe('Personality changes gameplay', () => {
  it('Disciplined: tutoring raises the term score by 14 instead of 10', () => {
    const at = (traits: TraitId[]) => stateAt(SEED, 10, (s) => {
      s.character.traitIds = traits;
      s.currentEventId = 'academic-warning';
      s.termScore = 40;
    });
    expect(mustChoose(at(['disciplined', 'blunt', 'optimistic']), 'tutoring').termScore).toBe(54);
    expect(mustChoose(at(['ambitious', 'blunt', 'optimistic']), 'tutoring').termScore).toBe(50);
  });

  it('Impulsive: "Defend yourself" costs 14 affection instead of 10', () => {
    const at = (traits: TraitId[]) => stateAt(SEED, 9, (s) => {
      s.character.traitIds = traits;
      s.cast.friend.affection = 30;
      s.cast.friend.trust = 8;
      s.currentEventId = 'friendship-conflict';
    });
    expect(mustChoose(at(['impulsive', 'blunt', 'optimistic']), 'defend').cast.friend.affection).toBe(16);
    expect(mustChoose(at(['introverted', 'blunt', 'optimistic']), 'defend').cast.friend.affection).toBe(20);
  });

  it('Introverted: unlocks the headphones choice and enjoys a solo studio more', () => {
    const roommate = (traits: TraitId[]) => stateAt(SEED, 4, (s) => {
      s.character.traitIds = traits;
      s.currentEventId = 'roommate-conflict';
    });
    const ids = (s: GameState) => currentChoices(s).map((c) => c.id);
    expect(ids(roommate(['introverted', 'blunt', 'optimistic']))).toContain('headphones');
    expect(ids(roommate(['ambitious', 'blunt', 'optimistic']))).not.toContain('headphones');

    const studio = (traits: TraitId[]) => stateAt(SEED, 4, (s) => {
      s.character.traitIds = traits;
      s.money = 3000;
      s.stats.happiness = 50;
      s.currentEventId = 'moving-out';
    });
    expect(mustChoose(studio(['introverted', 'blunt', 'optimistic']), 'solo').stats.happiness).toBe(56);
    expect(mustChoose(studio(['ambitious', 'blunt', 'optimistic']), 'solo').stats.happiness).toBe(52);
  });

  it('Disciplined: paying an unexpected expense adds no stress', () => {
    const at = (traits: TraitId[]) => stateAt(SEED, 9, (s) => {
      s.character.traitIds = traits;
      s.character.hasCar = false;
      s.money = 1000;
      s.stats.stress = 40;
      s.currentEventId = 'unexpected-expense';
    });
    expect(mustChoose(at(['disciplined', 'blunt', 'optimistic']), 'pay').stats.stress).toBe(40);
    expect(mustChoose(at(['ambitious', 'blunt', 'optimistic']), 'pay').stats.stress).toBeGreaterThan(40);
  });
});

describe('Event state effects', () => {
  it('Unexpected Expense occurs at most once per year', () => {
    const state = stateAt(SEED, 9, (s) => {
      s.money = 1000;
      s.currentEventId = 'unexpected-expense';
    });
    const paid = mustChoose(state, 'card');
    expect(paid.flags.expenseYear).toBe(2);
    const sameYear = structuredClone(paid);
    sameYear.phase = 'play';
    expect(getEvent('unexpected-expense').requires).toBeDefined();
    const later = structuredClone(paid);
    later.time = toTime(CALENDAR[17]!);
    expect(continueGame(paid).phase).toBe('play');
    expect(meetsPrerequisites(getEvent('unexpected-expense'), sameYear)).toBe(false);
    expect(meetsPrerequisites(getEvent('unexpected-expense'), later)).toBe(true);
  });

  it('An accepted early job offer becomes the graduation offer only if the student graduates', () => {
    const offer = stateAt(SEED, 28, (s) => {
      s.applications = 12;
      s.interviews = 1;
      s.gpa = 3.1;
      s.currentEventId = 'graduation-job-offer';
    });
    const accepted = mustChoose(offer, 'accept');
    const employer = accepted.flags.earlyOfferEmployer;
    expect(typeof employer).toBe('string');
    const graduate = structuredClone(accepted);
    graduate.credits = 120;
    graduate.gpa = 3.1;
    expect(assess(graduate, makeRng(1)).offer?.employer).toBe(employer);
    const notGraduated = structuredClone(accepted);
    notGraduated.credits = 60;
    expect(assess(notGraduated, makeRng(1)).offer).toBeNull();
  });

  it('A failed negotiation rescinds the offer and uses the existing rescinded flag', () => {
    const offer = stateAt(SEED, 28, (s) => {
      s.applications = 12;
      s.interviews = 1;
      s.gpa = 3.1;
      s.currentEventId = 'graduation-job-offer';
    });
    const negotiate = getEvent('graduation-job-offer').choices(offer).find((c) => c.id === 'negotiate')!;
    expect(negotiate.resolve({ state: offer, rng: fixedRng(0.99) }).flags).toEqual({ rescinded: true });
    expect(negotiate.resolve({ state: offer, rng: fixedRng(0.01) }).flags).toMatchObject({ earlyOfferNegotiated: true });
  });

  it('A conduct warning lowers the graduation outlook score by 3', () => {
    const base = stateAt(SEED, 30, (s) => {
      s.credits = 120;
      s.gpa = 3.0;
    });
    const warned = structuredClone(base);
    warned.flags.conductWarning = true;
    expect(assess(base, makeRng(5)).score - assess(warned, makeRng(5)).score).toBeCloseTo(3, 9);
  });

  it('choosing in an event whose friend choice is unavailable is rejected by the engine', () => {
    const state = stateAt(SEED, 4, (s) => {
      s.cast.friend.status = 'ended';
      s.currentEventId = 'moving-out';
      s.money = 3000;
    });
    expect(choose(state, 'shared')).toBe(state);
  });
});

