import { backgroundById } from './backgrounds';
import { dateLine, type Beat } from './calendar';
import { addMemory, applyEffect, applyRelations } from './effects';
import { applyWeeks } from './economy';
import { friendActive } from './friendship';
import { JOBS } from './jobs';
import { firstName } from './names';
import { describeDeltas } from './presentation';
import { clamp, type Rng } from './rng';
import { dollars, termLabel, yearName } from './text';
import type {
  ActivityId,
  CastRole,
  Effect,
  GameState,
  Job,
  LifeState,
  PlannedSlot,
  SlotId,
  WeekPlan,
  WeekReport,
  WeekTurn,
} from './types';

import { lower, t } from '../i18n/text';
import { changeBond, npcFree, revealFact } from './npc/world';
/**
 * The weekly life layer (weekly pace). Between story beats the player plans each week in nine
 * free-time slots; classes fill the weekday daytime. `runTurn` is the only code that advances a
 * week, for manual plans and Auto Simulation alike.
 */

export interface SlotDef {
  id: SlotId;
  day: string;
  part: string;
  weekend: boolean;
  night: boolean;
}

export const SLOTS: SlotDef[] = [
  { id: 'mon', day: t('Mon'), part: t('Evening'), weekend: false, night: true },
  { id: 'tue', day: t('Tue'), part: t('Evening'), weekend: false, night: true },
  { id: 'wed', day: t('Wed'), part: t('Evening'), weekend: false, night: true },
  { id: 'thu', day: t('Thu'), part: t('Evening'), weekend: false, night: true },
  { id: 'fri', day: t('Fri'), part: t('Evening'), weekend: false, night: true },
  { id: 'sat-day', day: t('Sat'), part: t('Day'), weekend: true, night: false },
  { id: 'sat-night', day: t('Sat'), part: t('Night'), weekend: true, night: true },
  { id: 'sun-day', day: t('Sun'), part: t('Day'), weekend: true, night: false },
  { id: 'sun-night', day: t('Sun'), part: t('Night'), weekend: true, night: true },
];

export const SLOT_IDS = SLOTS.map((slot) => slot.id);

/** Shifts a job takes every week, by load. Pay and job stress stay in `applyWeeks`. */
export const WORK_SLOTS: Record<Job['load'], SlotId[]> = {
  light: ['sat-day'],
  medium: ['tue', 'sat-day'],
  heavy: ['mon', 'wed', 'sat-day'],
};

const PARTY_SLOTS = new Set<SlotId>(['thu', 'fri', 'sat-night']);

export interface ActivityDef {
  id: ActivityId;
  label: string;
  blurb: string;
  /** Per-slot effect before trait tuning. */
  effect: Effect;
  /** A reason the activity cannot be planned in this slot, or null. */
  blocked?: (state: GameState, slot: SlotDef) => string | null;
}

const inSession = (state: GameState) => currentTurn(state)?.inSession ?? state.time.term !== 'summer';

export const ACTIVITIES: Record<ActivityId, ActivityDef> = {
  free: {
    id: 'free',
    label: t('Free time'),
    blurb: t('Nothing planned. Scrolling, snacks, a nap that was not on purpose.'),
    effect: { energy: 2, stress: -0.3 },
  },
  rest: {
    id: 'rest',
    label: t('Rest'),
    blurb: t('Sleep, a shower that lasts too long, no obligations.'),
    effect: { energy: 6, stress: -1.2, health: 0.5, happiness: 0.2 },
  },
  study: {
    id: 'study',
    label: t('Study'),
    blurb: t('Readings, problem sets, the library at the hour it gets quiet.'),
    effect: { energy: -2, stress: 1 },
  },
  exercise: {
    id: 'exercise',
    label: t('Work out'),
    blurb: t('The rec center, a run, a pickup game.'),
    effect: { energy: -2, health: 1.2, stress: -1.2, happiness: 0.6, social: 0.1 },
  },
  hangout: {
    id: 'hangout',
    label: t('Hang out'),
    blurb: t('Time with someone, on purpose.'),
    effect: {},
  },
  party: {
    id: 'party',
    label: t('Go out'),
    blurb: t('A party, a bar, somebody’s apartment with a speaker. Costs money and tomorrow.'),
    effect: { happiness: 2, social: 1.5, reputation: 0.3, energy: -5, stress: -1, money: -20, health: -0.5 },
    blocked: (_state, slot) => (PARTY_SLOTS.has(slot.id) ? null : t('Nothing is happening tonight.')),
  },
  club: {
    id: 'club',
    label: t('Club'),
    blurb: t('Meetings, practice, the group chat that becomes your group.'),
    effect: { social: 1, happiness: 1, network: 0.12, reputation: 0.2, energy: -2, stress: -0.5 },
  },
  shift: {
    id: 'shift',
    label: t('Extra shift'),
    blurb: t('More hours at work. More money, less of you.'),
    effect: { energy: -4, stress: 1.5 },
    blocked: (state) => (state.job ? null : t('You do not have a job.')),
  },
  'job-hunt': {
    id: 'job-hunt',
    label: t('Look for work'),
    blurb: t('Job boards, a résumé, asking around. Might turn into a job.'),
    effect: { energy: -2, stress: 1 },
    blocked: (state) => (state.job ? t('You already have a job.') : null),
  },
  career: {
    id: 'career',
    label: t('Career prep'),
    blurb: t('Applications, cover letters, the career center’s strong coffee.'),
    effect: { energy: -2, stress: 1.2, network: 0.15, skills: 0.08 },
  },
  project: {
    id: 'project',
    label: t('Side project'),
    blurb: t('Something of your own. Six sessions finish one.'),
    effect: { energy: -3, stress: 1, skills: 0.2, happiness: 0.3 },
  },
  explore: {
    id: 'explore',
    label: t('Explore'),
    blurb: t('Campus corners, the city, a café you have not tried.'),
    effect: { happiness: 1, stress: -0.6, energy: -1, money: -6, network: 0.05 },
  },
  hobby: {
    id: 'hobby',
    label: t('Hobby'),
    blurb: t('Music, drawing, games, whatever is yours.'),
    effect: { happiness: 1.2, stress: -1.5, energy: -0.5, money: -3 },
  },
  'call-home': {
    id: 'call-home',
    label: t('Call home'),
    blurb: t('Someone asks if you are eating. You lie a little.'),
    effect: { happiness: 0.6, stress: -1 },
  },
  work: {
    id: 'work',
    label: t('Work shift'),
    blurb: t('Your scheduled shift.'),
    effect: {},
  },
};

/** Activities the planner offers, in display order. `work` is assigned, never chosen. */
export const PLANNABLE: ActivityId[] = [
  'study', 'rest', 'free', 'exercise', 'hangout', 'party', 'club', 'hobby', 'explore',
  'project', 'career', 'shift', 'job-hunt', 'call-home',
];

/** Term-score change for the week by study sessions (0, 1, 2, 3, 4, 5+). One session holds steady. */
export const STUDY_EFFORT = [-0.6, 0, 0.35, 0.6, 0.8, 0.9] as const;
/** Sleep and class load per in-session week; breaks recover more. */
export const BASE_ENERGY = { session: 8, break: 12 } as const;
/** What a week of classes does to you before any plans; breaks ease off. */
export const BASE_WEEK: { session: Effect; break: Effect } = {
  session: { stress: 3.5, happiness: -1.5 },
  break: { stress: -2, happiness: 0.5 },
};
export const SKIP_CLASSES: Effect = { termScore: -1.5, energy: 5, stress: -1 };
export const PROJECT_SESSIONS = 6;
export const CLUB_JOIN_VISITS = 3;
/** After this many weeks apart, an active friendship starts to fade. */
export const DRIFT_AFTER_WEEKS = 4;
/** Time together raises affection and trust more slowly as they approach this value. */
export const RELATIONSHIP_CEILING = 100;
/** Each week, mood moves this fraction of the way back toward the baseline. */
export const MOOD_SETTLE = 0.1;
export const MOOD_BASELINE = 55;
/** Applications sent per week of career prep, at most. */
export const MAX_APPLICATIONS_PER_WEEK = 2;

export const CLUB_NAMES = [t('Intramural volleyball'), t('Film society'), t('Climbing club'), t('Student radio'), t('Debate team'), t('Cooking club')];

// ---- Calendar ---------------------------------------------------------------------------

/**
 * The playable turns leading up to a calendar beat. The beat's `span` weeks end at `beat.week`;
 * weeks at or before 0 are the break before the term and are condensed into one turn, and
 * summer is three four-week turns. Arrival beats have no planning.
 */
export function turnsFor(beat: Beat): WeekTurn[] {
  if (beat.focus === 'arrival') return [];
  if (beat.term === 'summer') {
    const each = beat.span / 3;
    return [t('Early summer'), t('Midsummer'), t('Late summer')].map((label) => ({ label, term: 'summer', weeks: each, inSession: false }));
  }
  const turns: WeekTurn[] = [];
  const first = beat.week - beat.span + 1;
  const breakWeeks = Math.max(0, 1 - first);
  if (breakWeeks > 0) {
    turns.push({ label: beat.term === 'spring' ? t('Winter break') : t('Break'), term: beat.term, weeks: breakWeeks, inSession: false });
  }
  for (let week = Math.max(1, first); week <= beat.week; week += 1) {
    turns.push({ label: t`${termLabel(beat.term)} · Week ${week}`, term: beat.term, weeks: 1, inSession: true });
  }
  return turns;
}

export function currentTurn(state: GameState): WeekTurn | null {
  return state.week?.turns[state.week.index] ?? null;
}

/** The date to show: the week being planned, or the story beat. */
export function whenLine(state: GameState): string {
  const lived = state.pace === 'life' && state.phase === 'outcome' && state.daily?.scene?.lived !== undefined
    ? state.week?.turns[state.daily.scene.lived]
    : undefined;
  const turn = lived ?? currentTurn(state);
  return turn ? t`${yearName(state.time.year)} · ${turn.label}` : dateLine(state.time);
}

export function emptyLife(): LifeState {
  return { projectProgress: 0, clubVisits: 0, jobLeads: 0, lastSeen: {}, totals: {}, lastPlan: null, report: null };
}

// ---- People -----------------------------------------------------------------------------

const HANGOUT_ORDER: CastRole[] = ['friend', 'roommate', 'interest', 'network', 'mentor'];

/** How often each person is busy in a given slot, and what they are doing instead. */
const BUSY: Record<CastRole, { chance: number; reasons: string[] }> = {
  friend: { chance: 0.25, reasons: [t('has a lab until late'), t('is at practice'), t('is out with other friends'), t('is buried in a problem set')] },
  roommate: { chance: 0.2, reasons: [t('is at work'), t('went home for the night'), t('has people over'), t('is asleep at a confusing hour')] },
  interest: { chance: 0.3, reasons: [t('is busy tonight'), t('has plans with friends'), t('did not text back in time')] },
  network: { chance: 0.45, reasons: [t('is at a networking mixer'), t('is in back-to-back meetings'), t('is “slammed this week”')] },
  mentor: { chance: 0.3, reasons: [t('cancelled office hours'), t('is at a conference'), t('has a grant deadline')] },
};

function hash(...parts: (number | string)[]): number {
  let n = 2166136261;
  for (const part of parts) {
    const text = String(part);
    for (let i = 0; i < text.length; i += 1) n = Math.imul(n ^ text.charCodeAt(i), 16777619) >>> 0;
    n = Math.imul(n ^ 0x2f, 16777619) >>> 0;
  }
  return n >>> 0;
}

/** People the player can plan time with (known, and not hidden by the story). */
export function hangoutPeople(state: GameState): CastRole[] {
  return HANGOUT_ORDER.filter((role) => state.cast[role].known);
}

/** Why a person cannot be seen in this slot this week, or null. Deterministic per week and slot. */
export function unavailable(state: GameState, role: CastRole, slot: SlotDef): string | null {
  const person = state.cast[role];
  const name = firstName(person.name);
  if (!person.known) return t`You do not know ${name} yet.`;
  if (role === 'friend' && !friendActive(state)) return t`You and ${name} are not speaking.`;
  if (role === 'interest' && state.stage === 'ex') return t`${name} is your ex now.`;
  if (role === 'mentor' && (slot.weekend || !inSession(state))) return t`${name} only holds office hours on weekdays during the term.`;
  if (role === 'roommate' && !inSession(state) && state.housing.kind !== 'apartment') return t`${name} is home for the break.`;
  const busy = BUSY[role];
  const roll = hash(state.seed, state.weeksLived, role, slot.id) / 4294967296;
  if (roll < busy.chance) return `${name} ${busy.reasons[hash(state.seed, state.weeksLived, role, slot.id, 'why') % busy.reasons.length]}.`;
  return null;
}

/** Effects of one slot spent with a person. */
export function hangoutEffect(state: GameState, role: CastRole): { effect: Effect; affection: number; trust: number } {
  switch (role) {
    case 'friend':
      return { effect: { happiness: 1.2, stress: -1.2, social: 0.8, energy: -2, money: -10 }, affection: 1.2, trust: 0.8 };
    case 'roommate':
      return { effect: { happiness: 0.8, stress: -0.8, social: 0.5, energy: -1 }, affection: 1.2, trust: 0.8 };
    case 'interest':
      return state.stage === 'dating' || state.stage === 'serious'
        ? { effect: { happiness: 1.8, stress: -1.2, social: 0.5, energy: -2, money: -25 }, affection: 2, trust: 1 }
        : { effect: { happiness: 1.2, stress: -0.6, social: 0.5, energy: -1.5, money: -12 }, affection: 2, trust: 0.6 };
    case 'network':
      return { effect: { network: 0.3, social: 0.3, energy: -1.5, money: -6 }, affection: 1, trust: 0.4 };
    case 'mentor':
      return { effect: { network: 0.12, skills: 0.08, energy: -1.5, stress: 0.5 }, affection: 1, trust: 0.8 };
  }
}

export function hangoutLabel(state: GameState, role: CastRole): string {
  const name = firstName(state.cast[role].name);
  if (role === 'mentor') return t`Office hours with ${name}`;
  if (role === 'network') return t`Coffee with ${name}`;
  if (role === 'interest' && (state.stage === 'dating' || state.stage === 'serious')) return t`Date with ${name}`;
  return t`Hang out with ${name}`;
}

export function npcHangoutLabel(state: GameState, npcId: string): string {
  const name = state.world.npcs[npcId]?.name.split(' ')[0] ?? npcId;
  return t`Hang out with ${name}`;
}

/** Puts each accepted invitation into its slot when that slot is still free. */
export function placeInvites(state: GameState, plan: WeekPlan): WeekPlan {
  const out: WeekPlan = { ...plan, slots: { ...plan.slots } };
  for (const invite of state.phone?.invites ?? []) {
    if (invite.status !== 'accepted') continue;
    const slot = SLOTS.find((item) => item.id === invite.slot);
    if (!slot) continue;
    const current = out.slots[slot.id];
    if (current && current.activity !== 'free' && current.activity !== 'rest') continue;
    const planned: PlannedSlot = { activity: 'hangout', npc: invite.npc };
    if (!slotProblem(state, slot, planned, out)) out.slots[slot.id] = planned;
  }
  return out;
}

// ---- Plans ------------------------------------------------------------------------------

export function workSlotsFor(state: GameState): SlotId[] {
  return state.job ? WORK_SLOTS[state.job.load] : [];
}

/** Why a planned slot cannot happen as written, or null. */
export function slotProblem(state: GameState, slot: SlotDef, planned: PlannedSlot, plan?: WeekPlan): string | null {
  const working = state.job && !plan?.quitJob && workSlotsFor(state).includes(slot.id);
  if (working) return planned.activity === 'work' ? null : t('This is a work shift.');
  if (planned.activity === 'work') return t('No shift is scheduled here.');
  const def = ACTIVITIES[planned.activity];
  if (!def) return t('Unknown activity.');
  if (planned.activity === 'shift' && plan?.quitJob) return t('You are quitting your job.');
  const blocked = def.blocked?.(state, slot) ?? null;
  if (blocked) return blocked;
  if (planned.activity === 'hangout') {
    if (planned.npc) {
      const npc = state.world?.npcs[planned.npc];
      if (!npc?.bond.contact || npc.gone) return t('They are not around.');
      return npcFree(state, npc, slot.id, inSession(state)) ? null : t`${npc.name.split(' ')[0]} is busy.`;
    }
    if (!planned.with) return t('Choose someone.');
    return unavailable(state, planned.with, slot);
  }
  return null;
}

export function blankPlan(state: GameState): WeekPlan {
  const work = new Set(workSlotsFor(state));
  const slots = Object.fromEntries(
    SLOTS.map((slot) => [slot.id, { activity: work.has(slot.id) ? 'work' : 'free' } satisfies PlannedSlot]),
  ) as Record<SlotId, PlannedSlot>;
  return { slots, skipClasses: false, quitJob: false };
}

/** A copy of the plan with every slot made valid for this week: invalid slots become free time. */
export function normalizePlan(state: GameState, plan: WeekPlan): WeekPlan {
  const quitJob = Boolean(plan.quitJob && state.job);
  const out: WeekPlan = { slots: { ...plan.slots }, skipClasses: Boolean(plan.skipClasses), quitJob };
  const work = new Set(quitJob ? [] : workSlotsFor(state));
  for (const slot of SLOTS) {
    if (work.has(slot.id)) {
      out.slots[slot.id] = { activity: 'work' };
      continue;
    }
    const planned = out.slots[slot.id] ?? { activity: 'free' };
    out.slots[slot.id] = slotProblem(state, slot, planned, out) ? { activity: 'free' } : { ...planned };
  }
  return out;
}

// ---- Running a week ---------------------------------------------------------------------

function addTo(total: Effect, effect: Effect, scale = 1): void {
  for (const [key, value] of Object.entries(effect) as [keyof Effect, number][]) {
    total[key] = (total[key] ?? 0) + value * scale;
  }
}

/** The study term-score change for `sessions` study sessions in one in-session week. */
export function studyEffort(sessions: number): number {
  const whole = Math.min(Math.floor(sessions), STUDY_EFFORT.length - 1);
  const next = Math.min(whole + 1, STUDY_EFFORT.length - 1);
  const frac = Math.min(sessions, STUDY_EFFORT.length - 1) - whole;
  return STUDY_EFFORT[whole]! + (STUDY_EFFORT[next]! - STUDY_EFFORT[whole]!) * frac;
}

/** Deterministic stat change of a plan (no chance-based results). Used for the planner preview. */
export function planEffect(state: GameState, plan: WeekPlan, turn: WeekTurn): Effect {
  const total: Effect = {};
  const scale = 1 + (turn.weeks - 1) / 3;
  let study = 0;
  for (const slot of SLOTS) {
    const planned = plan.slots[slot.id];
    if (!planned) continue;
    if (planned.activity === 'hangout' && planned.with) {
      addTo(total, hangoutEffect(state, planned.with).effect, scale);
      if (planned.with === 'mentor') study += 0.5;
      continue;
    }
    if (planned.activity === 'hangout' && planned.npc) {
      addTo(total, { happiness: 1, stress: -0.8, social: 0.6, energy: -1.5, money: -8 }, scale);
      continue;
    }
    if (planned.activity === 'study') {
      if (turn.inSession) study += 1;
      else addTo(total, { skills: 0.05 }, scale);
    }
    if (planned.activity === 'shift' && state.job) addTo(total, { money: Math.round(state.job.weekly * 0.3) }, scale);
    addTo(total, ACTIVITIES[planned.activity].effect, scale);
  }
  addTo(total, { energy: turn.inSession ? BASE_ENERGY.session : BASE_ENERGY.break }, scale);
  addTo(total, turn.inSession ? BASE_WEEK.session : BASE_WEEK.break, scale);
  if (turn.inSession) {
    total.termScore = (total.termScore ?? 0) + studyEffort(study);
    if (plan.skipClasses) addTo(total, SKIP_CLASSES);
  }
  return total;
}

function pickJob(state: GameState, rng: Rng): Job {
  const research = state.time.year >= 2 && (state.gpa ?? 0) >= 3.2;
  const pool = Object.values(JOBS).filter((job) => (job.research ? research : true) && (job.id !== 'delivery' || state.character.hasCar));
  return rng.pick(pool);
}

export interface TurnResult {
  report: WeekReport;
  /** Story events this week set in motion, to be told at the next beat. */
  queued: string[];
}

/**
 * Lives one turn of the plan on `state` (mutated): passive weekly economy, then every slot,
 * then relationships drifting. `rng` is the weekly layer's own stream. `nextFocus` is the focus
 * of the beat these weeks lead up to; story events are only queued for ordinary-life beats.
 */
export function runTurn(state: GameState, input: WeekPlan, turn: WeekTurn, rng: Rng, nextFocus: string): TurnResult {
  const before = structuredClone(state);
  const lines: string[] = [];
  const queued: string[] = [];
  const life = state.life;
  const plan = normalizePlan(state, input);

  if (plan.quitJob && state.job) {
    lines.push(t`You quit your job as ${lower(state.job.title)}.`);
    state.job = null;
  }

  const upkeep = applyWeeks(state, turn.weeks);
  if (upkeep) lines.push(upkeep);

  const scale = 1 + (turn.weeks - 1) / 3;
  const counts: Partial<Record<ActivityId, number>> = {};
  const seen: Partial<Record<CastRole, number>> = {};
  for (const slot of SLOTS) {
    const planned = plan.slots[slot.id]!;
    counts[planned.activity] = (counts[planned.activity] ?? 0) + 1;
    life.totals[planned.activity] = (life.totals[planned.activity] ?? 0) + 1;
    if (planned.activity === 'hangout' && planned.with) seen[planned.with] = (seen[planned.with] ?? 0) + 1;
    if (planned.activity === 'hangout' && planned.npc && state.world.npcs[planned.npc]) {
      const times = (seen as Record<string, number>)[`npc:${planned.npc}`] ?? 0;
      (seen as Record<string, number>)[`npc:${planned.npc}`] = times + 1;
    }
  }
  for (const key of Object.keys(seen)) {
    if (!key.startsWith('npc:') || !state.world) continue;
    const npc = state.world.npcs[key.slice(4)];
    const times = (seen as Record<string, number>)[key] ?? 0;
    if (!npc) continue;
    const weight = Math.min(times, 2) + Math.max(0, times - 2) * 0.5;
    changeBond(state, npc, 1.1 * weight, 0.7 * weight, { cast: false });
    npc.away = 0;
    npc.bond.lastContact = state.weeksLived;
    revealFact(state, npc, rng);
    const first = npc.name.split(' ')[0] ?? npc.name;
    lines.push(times === 1 ? t`Saw ${first}.` : t`Saw ${first} ${times} times.`);
  }

  applyEffect(state, planEffect(state, plan, turn));
  // Mood adapts: good and bad weeks both fade toward a baseline.
  const settle = 1 - (1 - MOOD_SETTLE) ** turn.weeks;
  state.stats.happiness = clamp(state.stats.happiness + (MOOD_BASELINE - state.stats.happiness) * settle, 0, 100);

  // People: the first two slots with someone in a week count fully, later ones half, and
  // closeness comes slower the closer you already are.
  for (const [role, times] of Object.entries(seen) as [CastRole, number][]) {
    if (String(role).startsWith('npc:')) continue;
    const { affection, trust } = hangoutEffect(state, role);
    const person = state.cast[role];
    const weight = (Math.min(times, 2) + Math.max(0, times - 2) * 0.5) * scale;
    const ease = (value: number) => Math.max(0.05, 1 - value / RELATIONSHIP_CEILING);
    applyRelations(state, [{
      who: role,
      affection: affection * weight * ease(person.affection),
      trust: trust * weight * ease(person.trust),
    }]);
    life.lastSeen[role] = state.weeksLived;
    const name = firstName(state.cast[role].name);
    lines.push(times === 1 ? t`Saw ${name}.` : t`Saw ${name} ${times} times.`);
  }

  if (counts.shift && state.job) lines.push(t`Picked up ${counts.shift} extra shift${counts.shift > 1 ? 's' : ''} (+${dollars(state.job.weekly * 0.3 * counts.shift * scale)}).`);

  if (counts.study) {
    lines.push(turn.inSession ? t`Studied ${counts.study} time${counts.study > 1 ? 's' : ''}.` : t`Studied ahead ${counts.study} time${counts.study > 1 ? 's' : ''}.`);
  } else if (turn.inSession) {
    lines.push(t('You did not open a book. It shows.'));
  }
  if (plan.skipClasses && turn.inSession) lines.push(t('You skipped class this week.'));

  if (counts.project) {
    life.projectProgress += counts.project * scale;
    while (life.projectProgress >= PROJECT_SESSIONS) {
      life.projectProgress -= PROJECT_SESSIONS;
      state.projects += 1;
      lines.push(t('You finished a side project. It goes on the résumé.'));
      addMemory(state, t('You finished a side project nobody assigned.'), 'warm');
    }
  }

  if (counts.club) {
    if (!state.clubs.length) {
      life.clubVisits += counts.club;
      if (life.clubVisits >= CLUB_JOIN_VISITS) {
        const club = rng.pick(CLUB_NAMES);
        state.clubs.push(club);
        lines.push(t`You are officially in ${club}.`);
        addMemory(state, t`You joined ${club} and started showing up.`, 'warm');
      } else {
        lines.push(t('You tried out a club.'));
      }
    } else {
      lines.push(`${state.clubs[0]} ×${counts.club}.`);
    }
  }

  if (counts.career) {
    if (state.time.year >= 3) {
      const sent = Math.min(counts.career, MAX_APPLICATIONS_PER_WEEK);
      state.applications += sent;
      lines.push(t`Sent ${sent} application${sent > 1 ? 's' : ''}.`);
    } else {
      lines.push(t('Polished the résumé and met a recruiter.'));
    }
  }

  if (counts['job-hunt'] && !state.job) {
    for (let i = 0; i < counts['job-hunt'] && !state.job; i += 1) {
      life.jobLeads += 1;
      if (rng.chance(Math.min(0.6, 0.2 + 0.1 * life.jobLeads))) {
        const job = pickJob(state, rng);
        state.job = { ...job };
        if (!state.jobsHeld.includes(job.title)) state.jobsHeld.push(job.title);
        life.jobLeads = 0;
        lines.push(t`You got hired: ${job.title} (${dollars(job.weekly)}/week). Shifts start next week.`);
      }
    }
    if (!state.job) lines.push(t('You looked for work. Nothing yet.'));
  }

  if (counts['call-home'] && state.money < 150) {
    const bg = backgroundById(state.character.backgroundId);
    if (rng.chance(0.15 + bg.parentShare * 0.6)) {
      const sent = Math.round(60 + bg.parentShare * 160);
      state.money += sent;
      lines.push(t`Home sent ${dollars(sent)} without being asked twice.`);
    }
  }

  if (counts.party && nextFocus === 'life' && !state.queue.length && rng.chance(0.12 * counts.party)) {
    queued.push('party');
  }
  if (counts.explore && nextFocus === 'life' && !state.queue.length && !queued.length
    && !state.cast.interest.known && !state.seen.includes('meet-someone') && (state.stage === 'none' || state.stage === 'ex')
    && state.time.year <= 3 && rng.chance(0.1 * counts.explore)) {
    queued.push('meet-someone');
  }

  // Friendships fade without contact. Roommates share a kitchen, so they do not drift.
  for (const role of ['friend', 'interest'] as const) {
    const person = state.cast[role];
    if (!person.known || (role === 'friend' && !friendActive(state))) continue;
    if (role === 'interest' && state.stage !== 'dating' && state.stage !== 'serious') continue;
    const last = life.lastSeen[role] ?? 0;
    const apart = state.weeksLived - last;
    if (apart > DRIFT_AFTER_WEEKS && person.affection > 15) {
      applyRelations(state, [{ who: role, affection: -0.6 * turn.weeks }]);
      if (apart === DRIFT_AFTER_WEEKS + 1) lines.push(t`You have not seen ${firstName(person.name)} in a while.`);
    }
  }

  if (state.stats.energy <= 10) {
    applyEffect(state, { stress: 3, health: -2, happiness: -1 });
    lines.push(t('You ran the week on fumes.'));
  }

  for (const id of queued) if (!state.queue.includes(id)) state.queue.push(id);

  const report: WeekReport = { label: turn.label, lines, deltas: describeDeltas(before, state) };
  life.report = report;
  life.lastPlan = plan;
  return { report, queued };
}

/** A short line for the bottom of the week report: how the term is going. */
export function termOutlook(state: GameState): string {
  const score = clamp(state.termScore, 0, 100);
  if (score >= 86) return t('Grades: excellent');
  if (score >= 76) return t('Grades: solid');
  if (score >= 64) return t('Grades: okay');
  if (score >= 52) return t('Grades: slipping');
  return t('Grades: in danger');
}
