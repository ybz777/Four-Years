import { beginTerm, resolveTerm } from './academics';
import { backgroundById } from './backgrounds';
import { CALENDAR, toTime } from './calendar';
import { carFor, luckFor } from './create';
import { addMemory, applyEffect, applyRelations } from './effects';
import { applyWeeks, postAnnualBill } from './economy';
import { EVENTS, fallbackEvent } from './events';
import type { GameEvent, Outcome } from './events/types';
import {
  assess,
  buildDeathEnding,
  buildEnding,
  ceremonyEvent,
  crossroadsEvent,
  dismissalLetter,
} from './finale';
import { endFriendship, restoreFriendship } from './friendship';
import { assignApartment, assignDorm, planRent } from './housing';
import { ambientWeather, seasonFor } from './locations';
import { MAJORS } from './majors';
import { rollPerson } from './names';
import { meetsPrerequisites } from './prereq';
import { describeDeltas } from './presentation';
import { clamp, makeRng, restoreRng, weightedPick, type Rng } from './rng';
import { traitList } from './traits';
import type { Archetype, Cast, CastRole, GameState, LifeDraft, LocationId, Person, PortraitSpec, WeekPlan } from './types';
import { currentTurn, emptyLife, runTurn, turnsFor } from './week';
import { emptyPhone, settleInvites, syncPhoneContacts, tickPhone } from './npc/phone';
import { changeBond, createWorld, emptyWorld, meetSomeone, simulateWorld, syncCast } from './npc/world';
import type { MeetPlace } from './npc/types';
import { DAILY_EVENTS, isDailyEvent } from './daily/events';
import { academicDrift, applyDaily, backgroundPlan, choiceImpact, describeLifeDeltas, enterDaily, enterFollowUp, enterStoryChain, seenIn, weekNotes } from './daily/loop';
import { daily, emptyDaily } from './daily/state';
import { isChainEvent, stepChains } from './daily/chains';
import { triggerFor } from './daily/triggers';
import { institutionOf, offersEvent } from './world';

import { t } from '../i18n/text';
/** The weekly layer's random stream starts from the seed, apart from the story stream. */
export function simSeed(seed: number): number {
  return (seed ^ 0x5bd1e995) >>> 0 || 1;
}

/** The social world's own stream, so story and weekly draws are unchanged by it. */
export function worldSeed(seed: number): number {
  return (seed ^ 0x27d4eb2f) >>> 0 || 1;
}

const MAP = new Map<string, GameEvent>(EVENTS.map((event) => [event.id, event]));
MAP.set(ceremonyEvent.id, ceremonyEvent);
MAP.set(crossroadsEvent.id, crossroadsEvent);
MAP.set(fallbackEvent.id, fallbackEvent);
for (const event of DAILY_EVENTS) MAP.set(event.id, event);

export function getEvent(id: string): GameEvent {
  const event = MAP.get(id);
  if (!event) throw new Error(`Missing event ${id}`);
  return event;
}

export function hasEvent(id: string): boolean {
  return MAP.has(id);
}

function makePerson(
  rng: Rng,
  taken: Set<string>,
  usedLooks: Set<string>,
  role: CastRole,
  archetype: Archetype,
  known: boolean,
  affection: number,
  trust: number,
): Person {
  const rolled = rollPerson(rng, taken, usedLooks);
  return {
    name: rolled.name,
    pronouns: rolled.pronouns,
    role,
    archetype,
    affection,
    trust,
    known,
    memories: [],
    portrait: rolled.portrait,
    status: 'active',
  };
}

function makeCast(rng: Rng, playerName: string, playerLook?: string): Cast {
  const taken = new Set<string>([playerName]);
  const usedLooks = new Set<string>();
  if (playerLook) usedLooks.add(playerLook);
  return {
    roommate: makePerson(rng, taken, usedLooks, 'roommate', 'roommate', true, 12, 8),
    friend: makePerson(rng, taken, usedLooks, 'friend', 'genuine', true, 24, 18),
    network: makePerson(rng, taken, usedLooks, 'network', 'network', true, 10, 2),
    interest: makePerson(rng, taken, usedLooks, 'interest', 'awkward', false, 0, 0),
    mentor: makePerson(rng, taken, usedLooks, 'mentor', 'mentor', true, 8, 6),
  };
}

function blankState(draft: LifeDraft, rng: Rng): GameState {
  const background = backgroundById(draft.backgroundId);
  const traits = traitList(draft.traitIds);
  const stress = clamp(
    34 + background.startStress + traits.reduce((sum, trait) => sum + trait.startStress, 0),
    0,
    100,
  );
  const happiness = clamp(
    58 + traits.reduce((sum, trait) => sum + trait.startHappiness, 0) - Math.max(0, background.startStress - 4),
    0,
    100,
  );
  const portrait: PortraitSpec = draft.portrait;
  return {
    version: 4,
    world: emptyWorld(),
    phone: emptyPhone(),
    seed: draft.seed,
    rng: rng.state(),
    pace: draft.pace ?? 'classic',
    simRng: simSeed(draft.seed),
    week: null,
    life: emptyLife(),
    phase: 'play',
    finale: 'none',
    beatIndex: 0,
    time: toTime(CALENDAR[0]!),
    character: {
      name: draft.name.trim() || 'Alex Morgan',
      pronouns: draft.pronouns,
      majorId: draft.majorId,
      backgroundId: draft.backgroundId,
      traitIds: [...draft.traitIds],
      portrait,
      hasCar: draft.hasCar,
      luck: draft.luck,
      origin: draft.origin,
    },
    stats: {
      energy: 72,
      stress,
      health: 82,
      happiness,
      social: 42,
      reputation: 36,
      skills: clamp(8 + background.startSkills + traits.reduce((sum, trait) => sum + trait.startSkills, 0), 0, 100),
      network: clamp(8 + background.connections, 0, 100),
    },
    money: background.startCash,
    debt: 0,
    gpa: null,
    credits: 0,
    qualityPoints: 0,
    termScore: 80,
    terms: [],
    probation: false,
    housing: assignDorm(rng),
    job: null,
    jobsHeld: [],
    cast: makeCast(rng, draft.name, draft.portrait.look),
    stage: 'none',
    flags: {},
    seen: [],
    recent: [],
    lastCategories: [],
    queue: [],
    currentEventId: 'move-in',
    sceneLocation: 'dorm',
    sceneWeather: 'golden',
    outcome: null,
    memories: [],
    internships: [],
    projects: 0,
    applications: 0,
    interviews: 0,
    ghosts: 0,
    offers: 0,
    gradIntent: 0,
    recommendations: 0,
    research: false,
    pregnant: false,
    child: false,
    record: false,
    clubs: [],
    ties: 0,
    hospitalizations: 0,
    banner: null,
    upkeepNote: null,
    weeksLived: 0,
    outlook: null,
    ending: null,
    death: null,
  };
}

function eligible(event: GameEvent, state: GameState, respectRecent: boolean): boolean {
  if (event.weight <= 0) return false;
  if (event.once && state.seen.includes(event.id)) return false;
  if (respectRecent && state.recent.includes(event.id)) return false;
  if (!offersEvent(institutionOf(state), event.id)) return false;
  if (respectRecent && coolingDown(event, state)) return false;
  return meetsPrerequisites(event, state);
}

/** Story events that should not come back within this many beats. */
const STORY_COOLDOWN: Record<string, number> = { 'career-fair': 8, 'entry-level': 8, ghosted: 8, 'ai-market': 10, party: 8, unpaid: 12, 'group-project': 8 };

function coolingDown(event: GameEvent, state: GameState): boolean {
  const seen = state.daily?.story?.[event.id];
  const base = STORY_COOLDOWN[event.id] ?? 6;
  // Classic and weekly see one story event per beat, so the same beat gap would hide events for most of a year.
  const wait = state.pace === 'life' ? base : Math.max(2, Math.round(base / 2));
  if (seen && state.beatIndex - seen.beat < wait) return true;
  if (event.id === 'career-fair' && state.daily?.chains?.active.some((run) => run.chain === 'career')) return true;
  if (state.flags.earlyOfferEmployer && (event.id === 'career-fair' || event.id === 'entry-level' || event.id === 'ghosted' || event.id === 'graduation-job-offer')) return true;
  return false;
}

function adjustedWeight(event: GameEvent, state: GameState): number {
  let weight = event.weight;
  const primary = event.categories[0];
  if (primary) weight *= institutionOf(state).opportunities[primary] ?? 1;
  {
    const seen = state.daily?.story?.[event.id];
    if (seen) weight /= 1 + seen.count * 0.8;
  }
  if (primary && state.lastCategories.includes(primary)) weight *= 0.42;
  if (state.money < 120 && event.categories.includes('money')) weight *= 1.35;
  if (state.housing.kind === 'apartment' && event.categories.includes('housing')) weight *= 1.2;
  if (state.time.year >= 3 && event.categories.includes('career')) weight *= 1.25;
  if ((state.stage === 'dating' || state.stage === 'serious') && event.categories.includes('dating')) weight *= 1.3;
  if (state.pregnant && event.categories.includes('risk')) weight *= 0.45;
  return weight;
}

function enterEvent(state: GameState, event: GameEvent, rng: Rng): void {
  state.currentEventId = event.id;
  if (event.once && !state.seen.includes(event.id)) state.seen.push(event.id);
  state.recent.push(event.id);
  state.recent = state.recent.slice(-5);
  if (state.daily && !isDailyEvent(event.id)) {
    const story = (state.daily.story ??= {});
    story[event.id] = { count: (story[event.id]?.count ?? 0) + 1, beat: state.beatIndex };
  }
  const primary = event.categories[0];
  if (primary) {
    state.lastCategories.unshift(primary);
    state.lastCategories = state.lastCategories.slice(0, 3);
  }
  const location = typeof event.location === 'function' ? event.location(state) : event.location;
  state.sceneLocation = location;
  if (typeof event.weather === 'function') state.sceneWeather = event.weather(state, rng);
  else if (event.weather) state.sceneWeather = event.weather;
  else state.sceneWeather = ambientWeather(seasonFor(state.time.term, state.time.week), location, rng);
}

function takeQueued(state: GameState): GameEvent | null {
  while (state.queue.length) {
    const id = state.queue.shift();
    if (!id) break;
    const event = MAP.get(id);
    if (!event) continue;
    if (event.once && state.seen.includes(event.id)) continue;
    return event;
  }
  return null;
}

/** The pool `pickEvent` draws from when nothing is queued: eligibility, then the focus filter. */
function drawPool(state: GameState): GameEvent[] {
  let pool = EVENTS.filter((event) => eligible(event, state, true));
  if (!pool.length) pool = EVENTS.filter((event) => eligible(event, state, false));
  const focused = pool.filter((event) => event.focuses?.includes(state.time.focus));
  if (focused.length) return focused;
  return pool.filter((event) => !event.focuses || event.focuses.includes(state.time.focus));
}

function peekQueued(state: GameState): GameEvent | null {
  for (const id of state.queue) {
    const event = MAP.get(id);
    if (!event) continue;
    if (event.once && state.seen.includes(event.id)) continue;
    return event;
  }
  return null;
}

/**
 * The events that could be presented on the current beat, without the random draw:
 * the next valid queued event if there is one, otherwise the weighted-draw pool.
 */
export function candidateEvents(state: GameState): GameEvent[] {
  const queued = peekQueued(state);
  if (queued) return [queued];
  const pool = drawPool(state);
  return pool.length ? pool : [fallbackEvent];
}

function pickEvent(state: GameState, rng: Rng): GameEvent {
  const queued = takeQueued(state);
  if (queued) return queued;
  const pool = drawPool(state);
  if (!pool.length) return fallbackEvent;
  return weightedPick(pool, (event) => adjustedWeight(event, state), rng);
}

function applyOutcome(state: GameState, outcome: Outcome): void {
  if (outcome.fatal) {
    state.death = outcome.fatal;
    if (outcome.memory) addMemory(state, outcome.memory, outcome.tone ?? 'serious', true);
    return;
  }
  applyEffect(state, outcome.effects);
  applyRelations(state, outcome.rel);
  if (outcome.friendship === 'end') endFriendship(state);
  if (outcome.friendship === 'restore') restoreFriendship(state);
  if (outcome.memory) addMemory(state, outcome.memory, outcome.tone ?? 'serious', Boolean(outcome.highlight));
  if (outcome.flags) {
    for (const [key, value] of Object.entries(outcome.flags)) {
      if (key === 'rentBump' && typeof value === 'number') state.housing.rent += value;
      state.flags[key] = value;
    }
  }
  if (outcome.queue) {
    for (const id of outcome.queue) {
      if (id && !state.queue.includes(id)) state.queue.push(id);
    }
  }
  if ('job' in outcome) {
    state.job = outcome.job ?? null;
    if (state.job && !state.jobsHeld.includes(state.job.title)) state.jobsHeld.push(state.job.title);
  }
  if (outcome.stage) state.stage = outcome.stage;
  if (outcome.pregnant) state.pregnant = true;
  if (outcome.clearPregnant) state.pregnant = false;
  if (outcome.child) state.child = true;
  if (outcome.internship) {
    state.internships.push({ ...outcome.internship, year: state.time.year });
  }
  if (outcome.projects) state.projects += outcome.projects;
  if (outcome.applications) state.applications += outcome.applications;
  if (outcome.interviews) state.interviews += outcome.interviews;
  if (outcome.ghosts) state.ghosts += outcome.ghosts;
  if (outcome.offers) state.offers += outcome.offers;
  if (outcome.gradIntent) state.gradIntent += outcome.gradIntent;
  if (outcome.recommendations) state.recommendations += outcome.recommendations;
  if (outcome.research) state.research = true;
  if (outcome.record) state.record = true;
  if (outcome.club && !state.clubs.includes(outcome.club)) state.clubs.push(outcome.club);
  if (outcome.ties) state.ties += outcome.ties;
  if (outcome.hospitalizations) state.hospitalizations += outcome.hospitalizations;
  if (outcome.majorId) {
    state.character.majorId = outcome.majorId;
    state.flags.declaredMajor = outcome.majorId;
  }
  if (state.money < -400) {
    const moved = Math.round(-state.money);
    state.debt += moved + 25;
    state.money = 0;
    state.stats.stress = clamp(state.stats.stress + 4, 0, 100);
  }
}

function openFinale(state: GameState, rng: Rng): void {
  state.outlook = assess(state, rng);
  state.flags.graduated = state.outlook.graduated;
  if (!state.outlook.graduated) state.flags.didNotGraduate = true;
  state.finale = 'ceremony';
  state.phase = 'play';
  state.outcome = null;
  enterEvent(state, ceremonyEvent, rng);
}

export function startGame(draft: LifeDraft): GameState {
  if (draft.origin === 'custom' && draft.backgroundId === 'wealthy') {
    throw new Error('The wealthy background is only available through Randomize.');
  }
  const safe: LifeDraft = {
    ...draft,
    name: draft.name.trim() || 'Alex Morgan',
    hasCar: carFor(draft.backgroundId, draft.seed),
    luck: luckFor(draft.seed),
  };
  const rng = makeRng(safe.seed);
  const state = blankState(safe, rng);
  createWorld(state, restoreRng(worldSeed(state.seed)));
  state.daily = emptyDaily(state.seed);
  applyWeeks(state, state.time.span);
  state.banner = postAnnualBill(state);
  beginTerm(state);
  const event = pickEvent(state, rng);
  enterEvent(state, event, rng);
  state.rng = rng.state();
  return state;
}

export function choose(state: GameState, choiceId: string): GameState {
  if (state.phase !== 'play' || state.death) return state;
  const event = getEvent(state.currentEventId);
  const choice = event.choices(state).find((item) => item.id === choiceId);
  if (!choice || choice.disabled?.(state)) return state;
  const next = structuredClone(state);
  if (!next.daily) next.daily = emptyDaily(next.seed);
  next.banner = null;
  if (isDailyEvent(event.id) && next.daily?.scene && (next.week || next.pace !== 'life')) {
    const stream = restoreRng(next.daily.rng);
    const result = choice.resolve({ state: next, rng: stream });
    applyOutcome(next, result);
    const action = result.daily ?? {};
    applyDaily(next, action, stream);
    stepChains(next, { event: event.id, choice: choice.id }, triggerFor(next, event.id, choice.id, result, stream));
    next.daily.rng = stream.state();
    if (next.pace === 'life') {
      const settled = structuredClone(next);
      let shown = next;
      if (!action.next) {
        const routine = structuredClone(settled);
        daily(routine).scene!.carried = [];
        if (action.invite?.accept) {
          const invite = routine.phone.invites.find((i) => i.id === action.invite!.id);
          if (invite) invite.status = 'declined';
        }
        liveDaily(routine);
        liveDaily(next);
        shown = choiceImpact(state, settled, next, routine);
      }
      const notes = action.next ? [] : weekNotes(settled, next);
      let deltas = describeLifeDeltas(state, shown);
      if (!deltas.length) deltas = describeLifeDeltas(state, next);
      next.outcome = { title: event.title, text: result.text, deltas, ...(notes.length ? { notes } : {}) };
    } else {
      next.daily.chainClock = (next.daily.chainClock ?? next.beatIndex) + 1;
      next.outcome = { title: event.title, text: result.text, deltas: describeDeltas(state, next) };
    }
    next.phase = 'outcome';
    return next;
  }
  const rng = restoreRng(next.rng);
  const outcome = choice.resolve({ state: next, rng });
  applyOutcome(next, outcome);
  if (next.daily && next.finale === 'none' && !outcome.fatal && !outcome.ending) {
    if (next.pace !== 'life') next.daily.chainClock = (next.daily.chainClock ?? next.beatIndex) + 1;
    const stream = restoreRng(next.daily.rng);
    if (event.id === 'scholarship' && (outcome.effects?.happiness ?? 0) > 0 && !next.daily.marks.includes('scholarship')) next.daily.marks.push('scholarship');
    const step = triggerFor(next, event.id, choice.id, outcome, stream);
    if (step || isChainEvent(event.id)) stepChains(next, { event: event.id, choice: choice.id }, step);
    else if (next.pace !== 'life') stepChains(next, { event: event.id, choice: choice.id });
    next.daily.rng = stream.state();
  }
  next.outcome = {
    title: event.title,
    text: outcome.fatal?.text ?? outcome.text,
    deltas: outcome.fatal ? [] : next.pace === 'life' ? describeLifeDeltas(state, next) : describeDeltas(state, next),
  };
  next.phase = 'outcome';
  if (outcome.ending && !outcome.fatal) {
    next.ending = buildEnding(next, rng, outcome.ending);
    if (next.finale === 'none') next.finale = 'crossroads';
  }
  next.rng = rng.state();
  return next;
}

export function continueGame(state: GameState): GameState {
  if (state.phase !== 'outcome') return state;
  const next = structuredClone(state);
  const rng = restoreRng(next.rng);

  if (next.death) {
    next.ending = next.ending ?? buildDeathEnding(next, rng);
    next.phase = 'dead';
    next.rng = rng.state();
    return next;
  }

  if (next.finale === 'dismissed') {
    next.phase = 'ending';
    next.rng = rng.state();
    return next;
  }

  if (next.currentEventId === 'crossroads') {
    if (!next.ending) next.ending = buildEnding(next, rng, { kind: 'uncertain' });
    next.phase = 'ending';
    next.rng = rng.state();
    return next;
  }

  if (next.currentEventId === 'ceremony') {
    next.currentEventId = 'crossroads';
    next.finale = 'crossroads';
    next.phase = 'play';
    next.outcome = null;
    next.upkeepNote = null;
    enterEvent(next, crossroadsEvent, rng);
    next.rng = rng.state();
    return next;
  }

  if (next.pace !== 'life' && isChainEvent(next.currentEventId)) {
    const d = daily(next);
    d.scene = null;
    if (enterStoryChain(next)) {
      next.rng = rng.state();
      return next;
    }
    const held = d.heldEvent;
    d.heldEvent = undefined;
    if (held === 'week-planner' && next.week) {
      enterWeek(next);
      next.rng = rng.state();
      return next;
    }
    if (held && hasEvent(held)) {
      enterEvent(next, getEvent(held), rng);
      next.phase = 'play';
      next.outcome = null;
      next.rng = rng.state();
      return next;
    }
  }

  if (next.pace === 'life' && next.week && isDailyEvent(next.currentEventId)) {
    const d = daily(next);
    if (d.scene?.next) {
      if (enterFollowUp(next)) return next;
      liveDaily(next);
    }
    d.scene = null;
    if (next.week.index < next.week.turns.length) {
      enterDaily(next);
      return next;
    }
    next.week = null;
    next.upkeepNote = null;
    enterEvent(next, pickEvent(next, rng), rng);
    next.phase = 'play';
    next.outcome = null;
    next.rng = rng.state();
    return next;
  }

  const termKey = `${next.time.year}-${next.time.term}`;
  if (next.time.focus === 'finals' && next.flags.resolvedTerm !== termKey) {
    const status = resolveTerm(next, rng);
    next.flags.resolvedTerm = termKey;
    if (status === 'dismissed' && next.time.year < 4) {
      next.flags.dismissed = true;
      next.finale = 'dismissed';
      next.ending = buildEnding(next, rng, { kind: 'dismissed' });
      next.outcome = {
        title: t('A letter from the registrar'),
        text: dismissalLetter(),
        deltas: [],
      };
      next.currentEventId = 'dismissal-letter';
      next.phase = 'outcome';
      next.rng = rng.state();
      return next;
    }
    if (status === 'dismissed') next.flags.didNotGraduate = true;
  }

  const onLast = next.beatIndex >= CALENDAR.length - 1;
  if (onLast && next.queue.length) {
    const queued = takeQueued(next);
    if (queued) {
      next.phase = 'play';
      next.outcome = null;
      enterEvent(next, queued, rng);
      next.rng = rng.state();
      return next;
    }
  }

  if (onLast) {
    openFinale(next, rng);
    next.rng = rng.state();
    return next;
  }

  const carriedBanner = next.time.focus === 'finals' ? next.banner : null;
  next.beatIndex += 1;
  const beat = CALENDAR[next.beatIndex];
  if (!beat) {
    openFinale(next, rng);
    next.rng = rng.state();
    return next;
  }
  next.time = toTime(beat);
  const turns = next.pace === 'weekly' || next.pace === 'life' ? turnsFor(beat) : [];
  if (beat.year >= 2 && beat.term === 'fall' && beat.week === 1 && next.housing.kind === 'dorm') {
    // Moving Out (final project) records a plan for Year 2. 'dorm' keeps the dorm for
    // Year 2 only; 'shared'/'solo' keep the existing apartment assignment but set the rent.
    const plan = beat.year === 2 ? next.flags.housingPlan : undefined;
    if (plan !== 'dorm') {
      next.housing = assignApartment(rng);
      const rent = planRent(plan);
      if (rent !== null) next.housing.rent = rent;
    }
  }
  // Weekly pace lives these weeks one turn at a time in `liveWeek` instead.
  next.upkeepNote = turns.length ? null : applyWeeks(next, beat.span);
  // Classic pace: the weeks that just passed still happen to everyone else.
  if (!turns.length) advanceSocial(next, beat.span, null);
  if (beat.term === 'fall' && beat.week === 1) {
    const bill = postAnnualBill(next);
    next.banner = carriedBanner ? `${carriedBanner} ${bill}` : bill;
    beginTerm(next);
  } else if (beat.term === 'spring' && beat.week === 4) {
    next.banner = carriedBanner;
    beginTerm(next);
  } else {
    next.banner = carriedBanner;
  }
  if (next.character.majorId === 'undeclared' && next.time.year >= 3 && !next.flags.forcedMajor) {
    const options = MAJORS.filter((major) => major.id !== 'undeclared');
    const picked = rng.pick(options);
    next.character.majorId = picked.id;
    next.flags.forcedMajor = true;
    addMemory(
      next,
      t`The registrar assigned you ${picked.name} through a portal you do not remember opening.`,
      'absurd',
      true,
    );
  }
  next.outcome = null;
  if (turns.length) {
    next.week = { turns, index: 0 };
    next.life.report = null;
    if (next.pace === 'life') enterDaily(next);
    else if (!showChainBefore(next, 'week-planner')) enterWeek(next);
    next.rng = rng.state();
    return next;
  }
  const event = pickEvent(next, rng);
  if (!showChainBefore(next, event.id)) enterEvent(next, event, rng);
  next.phase = 'play';
  next.rng = rng.state();
  return next;
}

/** On classic and weekly paces, a due chain is shown before the next story beat. */
function showChainBefore(state: GameState, held: string): boolean {
  if (state.pace === 'life' || state.finale !== 'none') return false;
  if (!enterStoryChain(state)) return false;
  daily(state).heldEvent = held;
  return true;
}

function homeLocation(state: GameState): LocationId {
  return state.housing.kind === 'apartment' ? 'apartment' : 'dorm';
}

/** Sets the scene for planning the current turn. */
function enterWeek(state: GameState): void {
  const turn = currentTurn(state);
  if (!turn) return;
  const sim = restoreRng(state.simRng);
  state.phase = 'week';
  state.currentEventId = 'week-planner';
  state.sceneLocation = homeLocation(state);
  state.sceneWeather = ambientWeather(seasonFor(turn.term, state.time.week), state.sceneLocation, sim);
  state.simRng = sim.state();
}

/**
 * One social step: the world moves, the phone delivers, and — when the player planned a week —
 * the week's activities can introduce new people and settle accepted invitations.
 * Uses the weekly random stream only.
 */
function advanceSocial(state: GameState, weeks: number, plan: WeekPlan | null, kept?: Set<string>, chosen?: Set<string>): void {
  if (!state.world || !state.phone) return;
  const sim = restoreRng(state.world.rng ?? worldSeed(state.seed));
  const inSession = state.time.term !== 'summer';
  for (let w = 0; w < weeks; w += 1) {
    simulateWorld(state, 1, sim, inSession);
    tickPhone(state, sim, inSession);
  }
  if (plan) {
    const counts: Partial<Record<string, number>> = {};
    for (const slot of Object.values(plan.slots)) counts[slot.activity] = (counts[slot.activity] ?? 0) + 1;
    const chances: [string, MeetPlace, number][] = [
      ['club', 'club', 0.28],
      ['party', 'party', 0.32],
      ['explore', 'campus', 0.18],
      ['shift', 'work', 0.2],
      ['career', 'career', 0.16],
      ['job-hunt', 'work', 0.12],
      ['hangout', 'mutual', 0.2],
    ];
    let met: ReturnType<typeof meetSomeone> = null;
    for (const [activity, place, p] of chances) {
      const n = chosen && !chosen.has(activity) ? 0 : counts[activity] ?? 0;
      // At most one new person a week, however busy the week was.
      if (n && !met && sim.chance(1 - (1 - p) ** n)) {
        met = meetSomeone(state, sim, place, true);
        if (met) {
          syncPhoneContacts(state);
          state.phone.notices.push({
            id: state.phone.next++,
            week: state.weeksLived,
            kind: 'system',
            text: t`You met ${met.name}. Their number is in your phone.`,
            read: false,
            important: false,
            ref: met.id,
          });
        }
      }
    }
    const ids = new Set<string>(kept);
    for (const slot of Object.values(plan.slots)) {
      if (slot.activity !== 'hangout') continue;
      if (slot.with && slot.with !== 'friend' && slot.with !== 'roommate' && slot.with !== 'interest' && slot.with !== 'network' && slot.with !== 'mentor') ids.add(`cast:${slot.with}`);
      if (slot.npc) ids.add(slot.npc);
    }
    settleInvites(state, ids);
    // Accepted invitations the player did not keep this week are broken promises.
    for (const invite of state.phone.invites) {
      if (invite.status !== 'accepted') continue;
      invite.status = 'expired';
      const npc = state.world.npcs[invite.npc];
      if (!npc) continue;
      npc.bond.slights += 1;
      changeBond(state, npc, -2, -1);
    }
  }
  syncCast(state);
  state.world.rng = sim.state();
}

/**
 * Lives the current week with `plan` (manual or Auto alike). After the last week before the
 * beat, the beat's story event is drawn exactly as in classic pace.
 */
export function liveWeek(state: GameState, plan: WeekPlan): GameState {
  if (state.phase !== 'week' || !state.week) return state;
  const turn = currentTurn(state);
  if (!turn) return state;
  const next = structuredClone(state);
  const sim = restoreRng(next.simRng);
  const result = runTurn(next, plan, turn, sim, next.time.focus);
  next.simRng = sim.state();
  advanceSocial(next, turn.weeks, plan);
  // The bill or GPA banner was shown on the first planner of this stretch.
  next.banner = null;
  next.week!.index += 1;
  if (next.week!.index < next.week!.turns.length) {
    enterWeek(next);
    return next;
  }
  next.week = null;
  next.upkeepNote = result.report.lines.length ? `${result.report.label}: ${result.report.lines.join(' ')}` : null;
  const rng = restoreRng(next.rng);
  const event = pickEvent(next, rng);
  if (!showChainBefore(next, event.id)) enterEvent(next, event, rng);
  next.phase = 'play';
  next.rng = rng.state();
  return next;
}

/** Lives the turn(s) a daily decision covers, through the same weekly simulation. */
function liveDaily(state: GameState): void {
  const d = daily(state);
  const week = state.week;
  if (!week || !d.scene) return;
  const { carried, span } = d.scene;
  d.scene.lived = week.index;
  for (let i = 0; i < span && week.index < week.turns.length; i += 1) {
    const turn = week.turns[week.index]!;
    const stream = restoreRng(d.rng);
    const actions = i === 0 ? carried : carried.map(({ focus }) => ({ focus: focus?.filter((a) => a !== 'party' && a !== 'shift' && a !== 'project' && a !== 'job-hunt' && a !== 'club') }));
    const plan = backgroundPlan(state, actions, stream);
    d.rng = stream.state();
    const kept = seenIn(state, plan);
    const sim = restoreRng(state.simRng);
    runTurn(state, plan, turn, sim, state.time.focus);
    state.simRng = sim.state();
    academicDrift(state);
    // On this pace new people mostly arrive through their own scenes.
    const chosen = new Set<string>(i === 0 ? actions.flatMap((a) => a.focus ?? []) : []);
    if (i === 0 && carried.some((a) => a.with)) chosen.add('hangout');
    advanceSocial(state, turn.weeks, plan, kept, chosen);
    week.index += 1;
  }
  d.scene.carried = [];
}

/** Moves a save from the old weekly planner onto the daily-life loop, keeping its progress. */
export function adoptLifePace(state: GameState): GameState {
  if (state.pace !== 'weekly') return state;
  const next = structuredClone(state);
  next.pace = 'life';
  next.daily = next.daily ?? emptyDaily(next.seed);
  if (next.phase === 'week' && next.week) enterDaily(next);
  return next;
}

export function currentChoices(state: GameState) {
  if (state.phase !== 'play') return [];
  return getEvent(state.currentEventId).choices(state);
}
