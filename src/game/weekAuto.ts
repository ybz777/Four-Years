import { FEATURES, needsAdjusted, personalityOf, type Features } from './auto';
import { hasTrait } from './traits';
import type { ActivityId, CastRole, Effect, GameState, PlannedSlot, WeekPlan, WeekTurn } from './types';
import {
  ACTIVITIES,
  BASE_ENERGY,
  blankPlan,
  currentTurn,
  hangoutEffect,
  hangoutLabel,
  hangoutPeople,
  placeInvites,
  PLANNABLE,
  PROJECT_SESSIONS,
  SLOTS,
  slotProblem,
  studyEffort,
} from './week';

import { t } from '../i18n/text';
/**
 * Auto Simulation for the weekly layer. It fills each free slot in order with the option the
 * character's personality values most, given what the week already holds: study sessions have
 * diminishing grade returns, repeated activities are worth less, and the projected energy,
 * stress and mood of the week so far change how much rest and fun are worth. The plan it
 * returns is lived by the same `liveWeek` as a manual plan.
 */

/** Activities that never take energy away, always allowed when the week is running low. */
const RECOVERY = new Set<ActivityId>(['rest', 'free', 'hobby', 'call-home']);
/** Below this projected energy only recovery is planned. */
const ENERGY_FLOOR = 14;
/** Each repeat of the same activity in a week is worth this fraction of the one before. */
const REPEAT_DECAY = 0.72;
/** A study session's term-score change matters for the whole term, so it counts several times over. */
const GRADE_HORIZON = 6;

const ROLE_WEIGHT: Record<CastRole, number> = { friend: 1, interest: 0.8, roommate: 0.6, network: 0.4, mentor: 0.5 };

interface Option {
  planned: PlannedSlot;
  key: string;
  label: string;
}

function options(state: GameState, slotIndex: number, plan: WeekPlan): Option[] {
  const slot = SLOTS[slotIndex]!;
  const out: Option[] = [];
  for (const activity of PLANNABLE) {
    if (activity === 'hangout') {
      for (const role of hangoutPeople(state)) {
        const planned: PlannedSlot = { activity, with: role };
        if (!slotProblem(state, slot, planned, plan)) out.push({ planned, key: `hangout:${role}`, label: hangoutLabel(state, role) });
      }
      for (const npc of Object.values(state.world?.npcs ?? {})) {
        if (!npc.bond.contact || npc.cast || npc.gone) continue;
        const planned: PlannedSlot = { activity: 'hangout', npc: npc.id };
        if (!slotProblem(state, slot, planned, plan)) out.push({ planned, key: `hangout:${npc.id}`, label: npc.name });
      }
      continue;
    }
    const planned: PlannedSlot = { activity };
    if (!slotProblem(state, slot, planned, plan)) out.push({ planned, key: activity, label: ACTIVITIES[activity].label });
  }
  return out;
}

interface Projection {
  energy: number;
  stress: number;
  happiness: number;
  money: number;
  study: number;
  counts: Record<string, number>;
}

function featuresFor(state: GameState, option: Option, turn: WeekTurn, projection: Projection): Features {
  const f = Object.fromEntries(FEATURES.map((key) => [key, 0])) as Features;
  const { activity, with: role } = option.planned;
  const fx: Effect = activity === 'hangout' && role
    ? hangoutEffect(state, role).effect
    : activity === 'hangout' && option.planned.npc
      ? { happiness: 1, stress: -0.8, social: 0.6, energy: -1.5, money: -8 }
      : { ...ACTIVITIES[activity].effect };
  if (activity === 'shift' && state.job) fx.money = (fx.money ?? 0) + state.job.weekly * 0.3;
  f.money = fx.money ?? 0;
  f.stress = fx.stress ?? 0;
  f.happiness = fx.happiness ?? 0;
  f.energy = fx.energy ?? 0;
  f.health = fx.health ?? 0;
  f.social = fx.social ?? 0;
  f.reputation = fx.reputation ?? 0;
  f.skills = fx.skills ?? 0;
  f.network = fx.network ?? 0;

  const extraStudy = activity === 'study' ? 1 : activity === 'hangout' && role === 'mentor' ? 0.5 : 0;
  if (extraStudy && turn.inSession) {
    f.grades = (studyEffort(projection.study + extraStudy) - studyEffort(projection.study)) * GRADE_HORIZON;
  } else if (activity === 'study') {
    f.skills += 0.5;
  }
  if (activity === 'hangout' && (role || option.planned.npc)) {
    if (!role) {
      f.social += 1;
    } else {
      const { affection, trust } = hangoutEffect(state, role);
      const times = projection.counts[option.key] ?? 0;
      const weight = times < 2 ? 1 : 0.5;
      f.relationships = (affection + 0.5 * trust) * ROLE_WEIGHT[role] * weight;
    }
  }
  if (activity === 'career') f.career = state.time.year >= 3 ? 1.5 : 0.6;
  if (activity === 'project') f.career = 4 / PROJECT_SESSIONS;
  if (activity === 'club') f.career = state.clubs.length ? 0.2 : 0.4;
  if (activity === 'job-hunt' && !state.job) f.money += (projection.counts['job-hunt'] ?? 0) === 0 ? 180 : 60;
  if (activity === 'party') {
    f.crowd = 1;
    f.thrill = 1;
    f.risk = -0.4;
  }
  return f;
}

function score(features: Features, base: Features, projection: Projection, repeats: number): number {
  const w = { ...base };
  if (projection.energy < 30) w.energy = Math.max(w.energy, 0.25) * 3;
  else if (projection.energy < 50) w.energy = Math.max(w.energy, 0.25) * 1.5;
  else if (projection.energy > 70) w.energy *= 0.3;
  if (projection.stress > 70) w.stress = Math.min(w.stress, -0.6) * 2;
  else if (projection.stress < 35) w.stress *= 0.5;
  if (projection.happiness < 40) w.happiness *= 2;
  if (projection.money < 150) w.money = Math.max(w.money, 0.008) * 5;
  let total = 0;
  for (const key of FEATURES) total += features[key] * w[key];
  // Repeats are worth less; costs are not discounted.
  return total > 0 ? total * REPEAT_DECAY ** repeats : total;
}

export interface WeekDecision {
  plan: WeekPlan;
  summary: string;
}

export function autoPlanWeek(state: GameState): WeekDecision {
  const turn = currentTurn(state);
  const plan = blankPlan(state);
  if (!turn) return { plan, summary: t('Nothing to plan.') };
  const personality = personalityOf(state.character.traitIds);
  const base = needsAdjusted(state, personality.weights);

  if (state.job && state.termScore < 55 && state.job.load === 'heavy' && state.money > 1500) plan.quitJob = true;
  if (turn.inSession && state.stats.energy < 15 && !hasTrait(state, 'disciplined')) plan.skipClasses = true;
  if (plan.quitJob) Object.assign(plan, blankPlan({ ...state, job: null }), { quitJob: true, skipClasses: plan.skipClasses });

  const projection: Projection = {
    energy: state.stats.energy + (turn.inSession ? BASE_ENERGY.session : BASE_ENERGY.break),
    stress: state.stats.stress,
    happiness: state.stats.happiness,
    money: state.money,
    study: 0,
    counts: {},
  };
  const picked: string[] = [];
  SLOTS.forEach((slot, index) => {
    if (plan.slots[slot.id].activity === 'work') {
      projection.energy -= 2;
      return;
    }
    let best: { option: Option; value: number } | null = null;
    for (const option of options(state, index, plan)) {
      const features = featuresFor(state, option, turn, projection);
      if (projection.energy + features.energy < ENERGY_FLOOR && !RECOVERY.has(option.planned.activity)) continue;
      const repeats = projection.counts[option.planned.activity === 'hangout' ? option.key : option.planned.activity] ?? 0;
      const value = score(features, base, projection, option.planned.activity === 'free' ? 0 : repeats);
      if (!best || value > best.value + 1e-9) best = { option, value };
    }
    const chosen = best?.option ?? { planned: { activity: 'free' as ActivityId }, key: 'free', label: t('Free time') };
    plan.slots[slot.id] = chosen.planned;
    const fx = featuresFor(state, chosen, turn, projection);
    projection.energy += fx.energy;
    projection.stress += fx.stress;
    projection.happiness += fx.happiness;
    projection.money += fx.money;
    if (chosen.planned.activity === 'study') projection.study += 1;
    if (chosen.planned.activity === 'hangout' && chosen.planned.with === 'mentor') projection.study += 0.5;
    const countKey = chosen.planned.activity === 'hangout' ? chosen.key : chosen.planned.activity;
    projection.counts[countKey] = (projection.counts[countKey] ?? 0) + 1;
    picked.push(chosen.label);
  });
  const placed = placeInvites(state, plan);
  return { plan: placed, summary: summarize(picked, placed) };
}

function summarize(picked: string[], plan: WeekPlan): string {
  const tally = new Map<string, number>();
  for (const label of picked) tally.set(label, (tally.get(label) ?? 0) + 1);
  const parts = [...tally.entries()].sort((a, b) => b[1] - a[1]).map(([label, n]) => (n > 1 ? `${label} ×${n}` : label));
  if (plan.skipClasses) parts.unshift(t('skipped class'));
  if (plan.quitJob) parts.unshift(t('quit the job'));
  return parts.join(', ');
}
