import { useMemo, useState } from 'react';
import type { ActivityId, CastRole, Effect, GameState, PlannedSlot, SlotId, WeekPlan } from '../game/types';
import {
  ACTIVITIES,
  currentTurn,
  hangoutLabel,
  hangoutPeople,
  normalizePlan,
  npcHangoutLabel,
  placeInvites,
  PLANNABLE,
  planEffect,
  SLOTS,
  slotProblem,
  termOutlook,
  type SlotDef,
} from '../game/week';
import { autoPlanWeek } from '../game/weekAuto';
import type { UiKey, UiVars } from '../i18n';
import { lower } from '../i18n/text';
import { useI18n } from '../i18n/react';

type Ui = (key: UiKey, vars?: UiVars) => string;

function encode(planned: PlannedSlot): string {
  if (planned.activity === 'hangout' && planned.npc) return `hangout:npc:${planned.npc}`;
  return planned.activity === 'hangout' && planned.with ? `hangout:${planned.with}` : planned.activity;
}

function decode(value: string): PlannedSlot {
  if (value.startsWith('hangout:npc:')) return { activity: 'hangout', npc: value.slice('hangout:npc:'.length) };
  const [activity, who] = value.split(':') as [ActivityId, CastRole | undefined];
  return who ? { activity, with: who } : { activity };
}

interface Option {
  value: string;
  label: string;
  problem: string | null;
}

function slotOptions(state: GameState, slot: SlotDef, plan: WeekPlan): Option[] {
  const out: Option[] = [];
  for (const activity of PLANNABLE) {
    if (activity === 'hangout') {
      for (const role of hangoutPeople(state)) {
        const planned: PlannedSlot = { activity, with: role };
        out.push({ value: encode(planned), label: hangoutLabel(state, role), problem: slotProblem(state, slot, planned, plan) });
      }
      for (const npc of Object.values(state.world.npcs)) {
        if (!npc.bond.contact || npc.cast || npc.gone) continue;
        const planned: PlannedSlot = { activity, npc: npc.id };
        out.push({ value: encode(planned), label: npcHangoutLabel(state, npc.id), problem: slotProblem(state, slot, planned, plan) });
      }
      continue;
    }
    const planned: PlannedSlot = { activity };
    const problem = slotProblem(state, slot, planned, plan);
    // Options that can never apply this week (no job, already employed) are left out entirely.
    if (problem && (activity === 'shift' || activity === 'job-hunt')) continue;
    out.push({ value: activity, label: ACTIVITIES[activity].label, problem });
  }
  return out;
}

function signed(n: number, digits = 0): string {
  const rounded = Number(n.toFixed(digits));
  return `${rounded > 0 ? '+' : rounded < 0 ? '−' : '±'}${Math.abs(rounded)}`;
}

function previewChips(effect: Effect, ui: Ui, formatMoney: (n: number) => string): string[] {
  const chips: string[] = [];
  const stat: [keyof Effect, UiKey][] = [['energy', 'chip.energy'], ['stress', 'chip.stress'], ['happiness', 'chip.mood'], ['health', 'chip.health'], ['social', 'chip.social']];
  for (const [key, label] of stat) {
    const value = effect[key] ?? 0;
    if (Math.abs(value) >= 0.5) chips.push(ui(label, { value: signed(value) }));
  }
  const money = effect.money ?? 0;
  if (Math.abs(money) >= 1) chips.push(ui('chip.money', { value: `${money > 0 ? '+' : '−'}${formatMoney(Math.abs(money))}` }));
  const grades = effect.termScore ?? 0;
  if (grades >= 0.3) chips.push(ui('chip.gradesUp'));
  else if (grades <= -0.3) chips.push(ui('chip.gradesDown'));
  return chips;
}

export function WeekPlanner({
  state,
  auto,
  autoNote,
  onLive,
  onAutoAll,
}: {
  state: GameState;
  auto: boolean;
  autoNote: string | null;
  onLive: (plan: WeekPlan) => void;
  onAutoAll: () => void;
}) {
  const { tr, ui, money } = useI18n();
  const turn = currentTurn(state);
  const [plan, setPlan] = useState<WeekPlan>(() =>
    placeInvites(state, state.life.lastPlan ? normalizePlan(state, state.life.lastPlan) : autoPlanWeek(state).plan),
  );
  const effect = useMemo(() => (turn ? planEffect(state, normalizePlan(state, plan), turn) : {}), [state, plan, turn]);
  if (!turn || !state.week) return null;
  const remaining = state.week.turns.slice(state.week.index).reduce((sum, item) => sum + item.weeks, 0);
  const report = state.life.report;

  function setSlot(id: SlotId, value: string) {
    setPlan((current) => ({ ...current, slots: { ...current.slots, [id]: decode(value) } }));
  }

  return (
    <>
      <div className="card-scroll planner">
        <p className="kicker">{ui('planner.kicker', { label: tr(state.time.label), count: remaining })}</p>
        <h2>{tr(turn.label)}</h2>
        <p className="planner-sub">
          {turn.inSession ? ui('planner.inSession') : ui('planner.noClasses')}
          {turn.weeks > 1 ? ui('planner.covers', { count: turn.weeks }) : ''}{' '}
          {ui('planner.status', { outlook: tr(termOutlook(state)), energy: Math.round(state.stats.energy), stress: Math.round(state.stats.stress), mood: Math.round(state.stats.happiness) })}
        </p>
        {state.banner && <p className="banner">{tr(state.banner)}</p>}
        {state.phone.invites.some((invite) => invite.status === 'accepted') && (
          <div className="week-report">
            <strong>{ui('planner.invites')}</strong>
            {state.phone.invites.filter((invite) => invite.status === 'accepted').map((invite) => (
              <p key={invite.id}>{ui('planner.with', { name: state.world.npcs[invite.npc]?.name ?? '' })} · {tr(invite.what)}</p>
            ))}
          </div>
        )}
        {autoNote && <p className="auto-chose">{autoNote}</p>}
        {report && (
          <div className="week-report">
            <strong>{ui('planner.last', { label: tr(report.label) })}</strong>
            {report.lines.map((line, i) => <p key={`${i}-${line}`}>{tr(line)}</p>)}
            {report.deltas.length > 0 && (
              <div className="deltas">{report.deltas.map((delta, i) => <span className="delta" key={`${i}-${delta}`}>{tr(delta)}</span>)}</div>
            )}
          </div>
        )}
        <div className="planner-grid" role="group" aria-label={ui('planner.gridAria')}>
          {SLOTS.map((slot) => {
            const planned = plan.slots[slot.id];
            const working = planned.activity === 'work' && !slotProblem(state, slot, planned, plan);
            const problem = working ? null : slotProblem(state, slot, planned, plan);
            return (
              <label key={slot.id} className={`slot${working ? ' work' : ''}${problem ? ' problem' : ''}`}>
                <span className="slot-when">{ui('planner.slot', { day: tr(slot.day), part: tr(slot.part) })}</span>
                {working ? (
                  <span className="slot-fixed">{ui('planner.shift', { job: tr(state.job?.title) })}</span>
                ) : (
                  <select value={encode(planned)} disabled={auto} onChange={(event) => setSlot(slot.id, event.target.value)}>
                    {slotOptions(state, slot, plan).map((option) => (
                      <option key={option.value} value={option.value} disabled={Boolean(option.problem)}>
                        {option.problem ? ui('planner.optionProblem', { label: tr(option.label), problem: tr(option.problem) }) : tr(option.label)}
                      </option>
                    ))}
                  </select>
                )}
                {problem && <small>{tr(problem)}</small>}
              </label>
            );
          })}
        </div>
        <div className="row planner-toggles">
          {turn.inSession && (
            <label className="check">
              <input type="checkbox" checked={plan.skipClasses} disabled={auto} onChange={(event) => setPlan({ ...plan, skipClasses: event.target.checked })} />
              {ui('planner.skip')}
            </label>
          )}
          {state.job && (
            <label className="check">
              <input type="checkbox" checked={plan.quitJob} disabled={auto} onChange={(event) => setPlan(normalizePlan(state, { ...plan, quitJob: event.target.checked }))} />
              {ui('planner.quit', { job: tr(lower(state.job.title)) })}
            </label>
          )}
        </div>
        <div className="deltas" aria-label={ui('planner.previewAria')}>
          {previewChips(effect, ui, money).map((chip) => <span className="delta" key={chip}>{chip}</span>)}
        </div>
      </div>
      <div className="planner-actions">
        <button className="primary" disabled={auto} onClick={() => onLive(plan)}>{ui('planner.live')}</button>
        <button className="ghost" disabled={auto} onClick={() => setPlan(autoPlanWeek(state).plan)}>{ui('planner.planForMe')}</button>
        <button className="ghost" disabled={auto} onClick={onAutoAll}>{ui('planner.autoUntil', { label: tr(state.time.label) })}</button>
      </div>
    </>
  );
}
