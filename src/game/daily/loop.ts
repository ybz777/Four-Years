import { t } from '../../i18n/text';
import { scoreToGpa } from '../academics';
import { applyEffect } from '../effects';
import { ambientWeather, seasonFor } from '../locations';
import { firstName } from '../names';
import { npcFirst } from '../npc/generate';
import { replyInThread, respondInvite, syncPhoneContacts } from '../npc/phone';
import type { Npc } from '../npc/types';
import { becomeContact, changeBond, contacts, remember, revealFact, syncCast } from '../npc/world';
import { clamp, restoreRng, weightedPick, type Rng } from '../rng';
import { dollars } from '../text';
import { hasTrait } from '../traits';
import type { ActivityId, CastRole, GameState, PlannedSlot, SlotId, WeekPlan } from '../types';
import { blankPlan, currentTurn, SLOTS, slotProblem, workSlotsFor } from '../week';
import { institutionOf, offersEvent } from '../world';
import { dueChain, noteShown } from './chains';
import { DAILY_BY_ID, DAILY_EVENTS, newPerson } from './events';
import { absences, daily, freeSlot, inSession, peers, termKey, type DailyAction, type DailyEvent, type Habit } from './state';

/** Ordinary decisions may cover two school weeks so a full life stays a reasonable length. */
export const MAX_SPAN = 2;

function weightOf(state: GameState, event: DailyEvent): number {
  if (event.followUp) return 0;
  const d = daily(state);
  let w = event.odds(state);
  if (w <= 0) return 0;
  if (d.recent.includes(event.id)) return 0;
  const last = d.last?.[event.id];
  if (event.cooldown && last !== undefined && d.played - last < event.cooldown) return 0;
  const inst = institutionOf(state);
  if (!offersEvent(inst, event.id)) return 0;
  const primary = event.categories[0];
  if (primary) w *= inst.opportunities[primary] ?? 1;
  const seen = d.counts[event.id] ?? 0;
  w /= 1 + seen * (event.id === 'daily-meet' ? 0.12 : 0.6);
  return w;
}

function pickScene(state: GameState, rng: Rng): { event: DailyEvent; npc?: string; invite?: number } {
  let pool = DAILY_EVENTS.filter((event) => weightOf(state, event) > 0);
  if (!pool.length) pool = DAILY_EVENTS.filter((event) => !event.followUp && event.odds(state) > 0);
  while (pool.length) {
    const event = weightedPick(pool, (e) => weightOf(state, e) || e.odds(state), rng);
    if (!event.cast) return { event };
    const cast = event.cast(state, rng);
    if (cast) return { event, ...cast };
    pool = pool.filter((e) => e !== event);
  }
  return { event: DAILY_BY_ID.get('daily-evening')! };
}

function open(state: GameState, event: DailyEvent, rng: Rng): void {
  const d = daily(state);
  state.currentEventId = event.id;
  state.phase = 'play';
  state.outcome = null;
  d.recent = [...d.recent, event.id].slice(-8);
  d.counts[event.id] = (d.counts[event.id] ?? 0) + 1;
  (d.last ??= {})[event.id] = d.played;
  const npc = d.scene?.npc;
  if (npc) d.featured = [...(d.featured ?? []).filter((id) => id !== npc), npc].slice(-3);
  const location = typeof event.location === 'function' ? event.location(state) : event.location;
  state.sceneLocation = location;
  const turn = currentTurn(state);
  state.sceneWeather = ambientWeather(seasonFor(turn?.term ?? state.time.term, state.time.week), location, rng);
}

/** A variant for this scene that differs from the one shown last time. */
function nextVariant(state: GameState, event: DailyEvent, rng: Rng): number {
  const count = event.variants ?? 1;
  if (count <= 1) return 0;
  const d = daily(state);
  const seen = (d.variants ??= {});
  let v = event.pickVariant ? event.pickVariant(state, rng) : rng.int(0, count - 1);
  if (v === seen[event.id]) v = (v + 1 + rng.int(0, count - 2)) % count;
  seen[event.id] = v;
  return v;
}

/** Presents the next daily-life situation for the current turn. */
export function enterDaily(state: GameState): void {
  const d = daily(state);
  const rng = restoreRng(d.rng);
  syncCast(state);
  const due = dueChain(state);
  noteShown(state, Boolean(due));
  if (due) {
    const { run, stage } = due;
    stage.onEnter?.(state, run, rng);
    const week = state.week!;
    const turn = week.turns[week.index]!;
    const following = week.turns[week.index + 1];
    d.scene = {
      ...(run.npc ? { npc: run.npc } : {}),
      variant: nextVariant(state, stage.event, rng),
      span: turn.inSession && following?.inSession ? MAX_SPAN : 1,
      carried: [],
    };
    open(state, stage.event, rng);
    d.rng = rng.state();
    return;
  }
  const picked = pickScene(state, rng);
  const week = state.week!;
  const turn = week.turns[week.index]!;
  const following = week.turns[week.index + 1];
  const urgent = picked.event.id === 'daily-invite' || picked.event.id === 'daily-text' || picked.event.id === 'daily-absence';
  const span = MAX_SPAN > 1 && !urgent && turn.inSession && following?.inSession && d.played > 0 ? MAX_SPAN : 1;
  d.scene = {
    ...(picked.npc ? { npc: picked.npc } : {}),
    ...(picked.invite !== undefined ? { invite: picked.invite } : {}),
    variant: nextVariant(state, picked.event, rng),
    span,
    carried: [],
  };
  open(state, picked.event, rng);
  d.rng = rng.state();
}

/**
 * Shows a due chain on classic or weekly pace, holding the story event that would have played.
 * Returns false when no chain is due.
 */
export function enterStoryChain(state: GameState): boolean {
  const due = dueChain(state);
  if (!due) return false;
  const d = daily(state);
  const rng = restoreRng(d.rng);
  syncCast(state);
  noteShown(state, true);
  const { run, stage } = due;
  stage.onEnter?.(state, run, rng);
  d.scene = {
    ...(run.npc ? { npc: run.npc } : {}),
    variant: nextVariant(state, stage.event, rng),
    span: 1,
    carried: [],
  };
  open(state, stage.event, rng);
  d.rng = rng.state();
  return true;
}

/** Opens the follow-up decision in the same week. Returns false if it cannot be staged. */
export function enterFollowUp(state: GameState): boolean {
  const d = daily(state);
  const scene = d.scene;
  const event = scene?.next ? DAILY_BY_ID.get(scene.next) : undefined;
  if (!scene || !event) return false;
  const rng = restoreRng(d.rng);
  delete scene.next;
  if (event.id === 'daily-meet') {
    const met = newPerson(state, rng, 'party');
    if (!met) {
      d.rng = rng.state();
      return false;
    }
    scene.npc = met.npc;
  }
  scene.variant = nextVariant(state, event, rng);
  open(state, event, rng);
  d.rng = rng.state();
  return true;
}

const HABIT_OF: Partial<Record<ActivityId, Habit>> = {
  study: 'study', party: 'social', club: 'social', explore: 'social', hangout: 'social',
  shift: 'work', 'job-hunt': 'work', career: 'work', project: 'work',
  rest: 'rest', hobby: 'rest', exercise: 'rest', 'call-home': 'rest',
};

/** Applies the social and lasting side of a daily choice. */
export function applyDaily(state: GameState, action: DailyAction, rng: Rng): void {
  const d = daily(state);
  const scene = d.scene;
  if (!scene) return;
  d.played += 1;
  if (action.meet) {
    const npc = state.world.npcs[action.meet];
    if (npc) {
      becomeContact(state, npc, rng);
      syncPhoneContacts(state);
    }
  }
  if (action.bond) {
    const b = action.bond;
    const npc = state.world.npcs[b.npc];
    if (npc) {
      syncCast(state);
      changeBond(state, npc, b.affection, b.trust ?? 0, { cast: true });
      npc.bond.lastContact = state.weeksLived;
      if (b.affection > 0) {
        npc.away = 0;
        npc.bond.slights = Math.max(0, npc.bond.slights - (b.affection >= 3 ? 1 : 0));
        npc.interest = clamp(npc.interest + 3, 0, 100);
      }
      if (b.slight) npc.bond.slights += 1;
      if (b.memory) remember(state, npc, b.kind ?? 'hangout', b.memory);
      if (b.reveal) revealFact(state, npc, rng);
      if (b.slight) {
        const th = state.phone.threads.find((item) => item.members.length === 1 && item.members[0] === npc.id);
        if (th) th.awaiting = false;
      }
    }
  }
  if (action.reply) replyInThread(state, action.reply.npc, action.reply.line);
  if (action.invite) respondInvite(state, action.invite.id, action.invite.accept);
  if (action.mark && !d.marks.includes(action.mark)) d.marks.push(action.mark);
  if (d.absenceTerm !== termKey(state)) {
    d.absenceTerm = termKey(state);
    d.absences = 0;
  }
  if (action.skip && inSession(state)) d.absences += 1;
  if (action.forgive) d.absences = 0;
  const shifts = action.focus?.filter((a) => a === 'shift').length ?? 0;
  d.overwork = shifts ? d.overwork + shifts : Math.max(0, d.overwork - 1);
  const habit = action.with ? 'social' : action.focus?.[0] ? HABIT_OF[action.focus[0]] : undefined;
  for (const key of Object.keys(d.habits) as Habit[]) d.habits[key] = Math.max(0, d.habits[key] - 0.15);
  if (habit) d.habits[habit] = Math.min(6, d.habits[habit] + 1);
  const { focus, with: who, skip, quit } = action;
  scene.carried.push({ ...(focus ? { focus } : {}), ...(who ? { with: who } : {}), ...(skip ? { skip } : {}), ...(quit ? { quit } : {}) });
  if (action.next) scene.next = action.next;
}

function personSlot(npc: Npc): PlannedSlot {
  return npc.cast ? { activity: 'hangout', with: npc.cast } : { activity: 'hangout', npc: npc.id };
}

/**
 * The week the player lives around their choice. The choice takes its slots first; the rest is
 * the character's routine, shaped by traits, recent habits, energy, stress, and money.
 */
export function backgroundPlan(state: GameState, actions: DailyAction[], rng: Rng): WeekPlan {
  const d = daily(state);
  const quit = actions.some((a) => a.quit) && Boolean(state.job);
  const plan = quit ? { ...blankPlan({ ...state, job: null }), quitJob: true } : blankPlan(state);
  plan.skipClasses = actions.some((a) => a.skip) && inSession(state);
  const used = new Set<SlotId>(quit ? [] : workSlotsFor(state));

  const place = (planned: PlannedSlot): boolean => {
    for (const slot of SLOTS) {
      if (used.has(slot.id)) continue;
      if (slotProblem(state, slot, planned, plan)) continue;
      plan.slots[slot.id] = { ...planned };
      used.add(slot.id);
      return true;
    }
    return false;
  };
  const see = (npc: Npc | undefined): boolean => {
    if (!npc || !npc.bond.contact || npc.gone) return false;
    const slot = freeSlot(state, npc, used);
    if (!slot) return false;
    plan.slots[slot] = personSlot(npc);
    used.add(slot);
    return true;
  };

  for (const action of actions) {
    if (action.with) see(state.world.npcs[action.with]);
    for (const activity of action.focus ?? []) place({ activity });
  }
  for (const invite of state.phone.invites) {
    if (invite.status !== 'accepted') continue;
    const npc = state.world.npcs[invite.npc];
    if (npc && !Object.values(plan.slots).some((s) => s.npc === npc.id || (npc.cast && s.with === npc.cast))) see(npc);
  }

  const h = d.habits;
  const tired = state.stats.energy < 35;
  const tense = state.stats.stress > 65;
  let study = 1 + (hasTrait(state, 'disciplined') || hasTrait(state, 'bookish') ? 1 : 0) + (h.study >= 2 ? 1 : 0);
  if (hasTrait(state, 'impulsive') && h.study < 1) study -= 1;
  if (tired || plan.skipClasses) study -= 1;
  if (state.termScore < 60 && !hasTrait(state, 'impulsive')) study += 1;
  const already = Object.values(plan.slots).filter((s) => s.activity === 'study').length;
  for (let i = already; i < clamp(study, 0, 3); i += 1) place({ activity: 'study' });

  if (state.stats.energy < 70) place({ activity: 'rest' });
  if (tired || tense || h.rest >= 2) place({ activity: 'rest' });

  if (rng.chance(hasTrait(state, 'introverted') ? 0.35 : 0.6 + h.social * 0.08)) {
    const people = peers(state).filter((n) => n.bond.affection > 0).slice(0, 4);
    if (people.length) see(rng.pick(people));
  }
  if ((state.stage === 'dating' || state.stage === 'serious') && rng.chance(0.6)) see(state.world.npcs['cast:interest']);
  if (state.clubs.length && rng.chance(0.5)) place({ activity: 'club' });
  if (rng.chance(0.35) && state.stats.health < 85) place({ activity: 'exercise' });
  if (state.time.year >= 3 && rng.chance(hasTrait(state, 'ambitious') ? 0.7 : 0.35)) place({ activity: 'career' });
  if (hasTrait(state, 'impulsive') && !tired && rng.chance(0.3)) place({ activity: 'party' });
  if (!Object.values(plan.slots).some((s) => s.activity === 'hobby')) place({ activity: 'hobby' });
  return plan;
}

/** People seen in a background week, for settling invitations. */
export function seenIn(state: GameState, plan: WeekPlan): Set<string> {
  const ids = new Set<string>();
  for (const slot of Object.values(plan.slots)) {
    if (slot.activity !== 'hangout') continue;
    if (slot.npc) ids.add(slot.npc);
    if (slot.with) ids.add(`cast:${slot.with}`);
  }
  // A promise made on the phone is kept even when the week has no open slot for it.
  for (const invite of state.phone.invites) if (invite.status === 'accepted') ids.add(invite.npc);
  return ids;
}

/** Background academic pressure from overwork and repeated absences. */
export function academicDrift(state: GameState): void {
  if (!inSession(state)) return;
  const d = daily(state);
  let drift = 0;
  if (d.overwork >= 3) drift -= 0.4;
  if (absences(state) >= 2) drift -= 0.2;
  if (state.stats.health < 40) drift -= 0.3;
  if (drift) applyEffect(state, { termScore: drift });
}

/**
 * The state to describe a daily choice with: everything the choice itself changed, including
 * the time it took in the week, without the routine week that would have happened anyway.
 */
export function choiceImpact(before: GameState, settled: GameState, after: GameState, routine: GameState): GameState {
  const shown = structuredClone(after);
  const impact = (b: number, s: number, a: number, r: number) => b + (a - b) - (r - s);
  shown.termScore = clamp(impact(before.termScore, settled.termScore, after.termScore, routine.termScore), 0, 100);
  const cash = impact(before.money - before.debt, settled.money - settled.debt, after.money - after.debt, routine.money - routine.debt);
  const change = cash - (before.money - before.debt);
  shown.money = before.money + change;
  shown.debt = before.debt;
  for (const key of Object.keys(before.stats) as (keyof GameState['stats'])[]) {
    shown.stats[key] = impact(before.stats[key], settled.stats[key], after.stats[key], routine.stats[key]);
  }
  for (const role of Object.keys(before.cast) as CastRole[]) {
    shown.cast[role].affection = impact(before.cast[role].affection, settled.cast[role].affection, after.cast[role].affection, routine.cast[role].affection);
  }
  for (const npc of Object.values(shown.world.npcs)) {
    const b = before.world.npcs[npc.id];
    const s = settled.world.npcs[npc.id];
    const r = routine.world.npcs[npc.id];
    if (b && s && r) npc.bond.affection = impact(b.bond.affection, s.bond.affection, npc.bond.affection, r.bond.affection);
  }
  return shown;
}

/** Compact, numeric consequences for the life pace. */
export function describeLifeDeltas(before: GameState, after: GameState): string[] {
  const lines: string[] = [];
  const gpa = Math.round((scoreToGpa(after.termScore) - scoreToGpa(before.termScore)) * 100) / 100;
  if (Math.abs(gpa) >= 0.01 && after.time.term !== 'summer') {
    lines.push(gpa > 0 ? t`GPA +${gpa.toFixed(2)}` : t`GPA −${(-gpa).toFixed(2)}`);
  }
  const money = Math.round(after.money - before.money);
  if (Math.abs(money) >= 1) lines.push(money > 0 ? t`Money +${dollars(money)}` : t`Money −${dollars(-money)}`);
  const debt = Math.round(after.debt - before.debt);
  if (Math.abs(debt) >= 1) lines.push(debt > 0 ? t`Debt +${dollars(debt)}` : t`Debt −${dollars(-debt)}`);
  const pairs: [keyof GameState['stats'], string][] = [
    ['stress', t('Stress')], ['energy', t('Energy')], ['health', t('Health')], ['happiness', t('Mood')],
    ['social', t('Social')], ['skills', t('Skill')], ['network', t('Network')], ['reputation', t('Reputation')],
  ];
  const stats = pairs
    .map(([key, label]) => ({ label, delta: Math.round(after.stats[key] - before.stats[key]) }))
    .filter((s) => Math.abs(s.delta) >= 1)
    .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta))
    .slice(0, 5);
  for (const s of stats) lines.push(`${s.label} ${s.delta > 0 ? '+' : '−'}${Math.abs(s.delta)}`);

  const bonds: { name: string; delta: number }[] = [];
  for (const role of Object.keys(after.cast) as CastRole[]) {
    const delta = Math.round(after.cast[role].affection - before.cast[role].affection);
    if (Math.abs(delta) >= 1) bonds.push({ name: firstName(after.cast[role].name), delta });
  }
  for (const npc of contacts(after)) {
    if (npc.cast) continue;
    const old = before.world.npcs[npc.id];
    if (!old?.bond.contact) {
      lines.push(t`New contact: ${npcFirst(npc)}`);
      continue;
    }
    const delta = Math.round(npc.bond.affection - old.bond.affection);
    if (Math.abs(delta) >= 1) bonds.push({ name: npcFirst(npc), delta });
  }
  bonds.sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));
  for (const b of bonds.slice(0, 2)) lines.push(`${b.name} ${b.delta > 0 ? '+' : '−'}${Math.abs(b.delta)}`);

  if (absences(after) > absences(before)) lines.push(t`Absences ${absences(after)}`);
  if (!before.job && after.job) lines.push(after.job.title);
  if (before.job && !after.job) lines.push(t('You stop working'));
  if (before.stage !== after.stage && after.stage === 'dating') lines.push(t('You are seeing someone'));
  if (before.stage !== after.stage && after.stage === 'ex') lines.push(t('A relationship ends'));
  return lines.slice(0, 10);
}

/** Notable things the background week produced. */
export function weekNotes(before: GameState, after: GameState): string[] {
  const notes: string[] = [];
  if (!before.job && after.job) notes.push(t`You got hired: ${after.job.title} (${dollars(after.job.weekly)}/week). Shifts start next week.`);
  if (!after.job && after.life.jobLeads > before.life.jobLeads) notes.push(t('You looked for work. Nothing yet.'));
  if (after.clubs.length > before.clubs.length) notes.push(t`You are officially in ${after.clubs[after.clubs.length - 1]}.`);
  if (after.projects > before.projects) notes.push(t('You finished a side project. It goes on the résumé.'));
  if (after.debt > before.debt + 1 && after.money <= 0) notes.push(t('A card declines. The balance moves somewhere that charges interest for the privilege.'));
  if (after.stats.energy <= 10) notes.push(t('You ran the week on fumes.'));
  return notes;
}
