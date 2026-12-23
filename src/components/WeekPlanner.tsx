import { useMemo, useState } from 'react';
import { dollars } from '../game/text';
import type { ActivityId, CastRole, Effect, GameState, PlannedSlot, SlotId, WeekPlan } from '../game/types';
import {
  ACTIVITIES,
  currentTurn,
  hangoutLabel,
  hangoutPeople,
  normalizePlan,
  PLANNABLE,
  planEffect,
  SLOTS,
  slotProblem,
  termOutlook,
  type SlotDef,
} from '../game/week';
import { autoPlanWeek } from '../game/weekAuto';

function encode(planned: PlannedSlot): string {
  return planned.activity === 'hangout' && planned.with ? `hangout:${planned.with}` : planned.activity;
}

function decode(value: string): PlannedSlot {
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

function previewChips(effect: Effect): string[] {
  const chips: string[] = [];
  const stat: [keyof Effect, string][] = [['energy', 'Energy'], ['stress', 'Stress'], ['happiness', 'Mood'], ['health', 'Health'], ['social', 'Social']];
  for (const [key, label] of stat) {
    const value = effect[key] ?? 0;
    if (Math.abs(value) >= 0.5) chips.push(`${label} ${signed(value)}`);
  }
  const money = effect.money ?? 0;
  if (Math.abs(money) >= 1) chips.push(`Money ${money > 0 ? '+' : '−'}${dollars(Math.abs(money))}`);
  const grades = effect.termScore ?? 0;
  if (grades >= 0.3) chips.push('Grades up');
  else if (grades <= -0.3) chips.push('Grades down');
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
  const turn = currentTurn(state);
  const [plan, setPlan] = useState<WeekPlan>(() =>
    state.life.lastPlan ? normalizePlan(state, state.life.lastPlan) : autoPlanWeek(state).plan,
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
        <p className="kicker">Week planner · {state.time.label} in {remaining} week{remaining === 1 ? '' : 's'}</p>
        <h2>{turn.label}</h2>
        <p className="planner-sub">
          {turn.inSession ? 'Classes in session.' : 'No classes.'}
          {turn.weeks > 1 ? ` This plan covers ${turn.weeks} weeks.` : ''} {termOutlook(state)} · Energy {Math.round(state.stats.energy)} · Stress {Math.round(state.stats.stress)} · Mood {Math.round(state.stats.happiness)}
        </p>
        {state.banner && <p className="banner">{state.banner}</p>}
        {autoNote && <p className="auto-chose">{autoNote}</p>}
        {report && (
          <div className="week-report">
            <strong>Last: {report.label}</strong>
            {report.lines.map((line) => <p key={line}>{line}</p>)}
            {report.deltas.length > 0 && (
              <div className="deltas">{report.deltas.map((delta) => <span className="delta" key={delta}>{delta}</span>)}</div>
            )}
          </div>
        )}
        <div className="planner-grid" role="group" aria-label="This week's plan">
          {SLOTS.map((slot) => {
            const planned = plan.slots[slot.id];
            const working = planned.activity === 'work' && !slotProblem(state, slot, planned, plan);
            const problem = working ? null : slotProblem(state, slot, planned, plan);
            return (
              <label key={slot.id} className={`slot${working ? ' work' : ''}${problem ? ' problem' : ''}`}>
                <span className="slot-when">{slot.day} · {slot.part}</span>
                {working ? (
                  <span className="slot-fixed">Shift · {state.job?.title}</span>
                ) : (
                  <select value={encode(planned)} disabled={auto} onChange={(event) => setSlot(slot.id, event.target.value)}>
                    {slotOptions(state, slot, plan).map((option) => (
                      <option key={option.value} value={option.value} disabled={Boolean(option.problem)}>
                        {option.problem ? `${option.label} — ${option.problem}` : option.label}
                      </option>
                    ))}
                  </select>
                )}
                {problem && <small>{problem}</small>}
              </label>
            );
          })}
        </div>
        <div className="row planner-toggles">
          {turn.inSession && (
            <label className="check">
              <input type="checkbox" checked={plan.skipClasses} disabled={auto} onChange={(event) => setPlan({ ...plan, skipClasses: event.target.checked })} />
              Skip classes this week
            </label>
          )}
          {state.job && (
            <label className="check">
              <input type="checkbox" checked={plan.quitJob} disabled={auto} onChange={(event) => setPlan(normalizePlan(state, { ...plan, quitJob: event.target.checked }))} />
              Quit {state.job.title.toLowerCase()}
            </label>
          )}
        </div>
        <div className="deltas" aria-label="Expected effect of this plan">
          {previewChips(effect).map((chip) => <span className="delta" key={chip}>{chip}</span>)}
        </div>
      </div>
      <div className="planner-actions">
        <button className="primary" disabled={auto} onClick={() => onLive(plan)}>Live this week</button>
        <button className="ghost" disabled={auto} onClick={() => setPlan(autoPlanWeek(state).plan)}>Plan for me</button>
        <button className="ghost" disabled={auto} onClick={onAutoAll}>Auto until {state.time.label}</button>
      </div>
    </>
  );
}
