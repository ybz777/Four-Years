import type { Rng } from '../rng';
import type { GameState } from '../types';
import { friendActive } from '../friendship';
import { available, daily, inSession, termKey, type DailyEvent } from './state';

export type ChainData = Record<string, string | number>;

/** The choice that caused a stage. */
export interface ChainCause {
  event: string;
  choice: string;
}

/** One running chain. */
export interface ChainRun {
  chain: string;
  stage: string;
  /** The choice that started the chain. */
  origin: ChainCause;
  /** The choice that scheduled the current stage. */
  parent: ChainCause;
  /** Daily decision index at which the stage becomes due. */
  due: number;
  /** Daily decision index after which the stage lapses. */
  expires: number;
  started: string;
  npc?: string;
  data: ChainData;
  /** Every stage and choice so far, as `stage:choice`. */
  path: string[];
}

export interface ChainRecord {
  chain: string;
  outcome: string;
  origin: ChainCause;
  path: string[];
  week: number;
}

export interface ChainState {
  active: ChainRun[];
  history: ChainRecord[];
  /** Daily decision index at which each chain last ended. */
  ended: Record<string, number>;
  /** Consecutive chain stages shown. */
  streak: number;
}

/** What a choice does to a chain. Without `to`, the chain ends with `end`. */
export interface ChainStep {
  chain: string;
  to?: string;
  /** Daily decisions to wait before the next stage. */
  delay?: number;
  data?: ChainData;
  npc?: string;
  end?: string;
}

export interface ChainStage {
  event: DailyEvent;
  /** Stages this one may lead to. Anything else is refused. */
  next?: string[];
  /** Why this stage cannot run now, or null if it can. */
  blocked?: (state: GameState, run: ChainRun) => string | null;
  /** Needs the chain's NPC to be around. */
  needsNpc?: boolean;
  /** Only runs during a school week. */
  session?: boolean;
  /** Runs when the stage is staged. */
  onEnter?: (state: GameState, run: ChainRun, rng: Rng) => void;
}

export interface ChainDef {
  id: string;
  stages: Record<string, ChainStage>;
  /** Stages a chain may begin at. */
  entry: string[];
  /** Chains sharing a group cannot run at the same time. */
  group?: string;
  /** Daily decisions before this chain may start again. */
  cooldown: number;
  /** Most stages one run may show. */
  maxSteps: number;
  /** The whole chain lapses when the term changes. */
  sameTerm?: boolean;
  /** Why the chain cannot start or continue, or null. */
  blocked?: (state: GameState, run: ChainRun) => string | null;
}

/** Most chains running at once. */
export const MAX_ACTIVE = 3;
/** Most chain stages shown back to back. */
export const MAX_STREAK = 2;
const LAPSE = 6;
const HISTORY = 40;

/** Other paces make fewer choices, so a life-pace delay of several decisions becomes one choice. */
function scaledDelay(state: GameState, delay: number): number {
  if (state.pace === 'life' || delay <= 0) return delay;
  return 1;
}

function lapseFor(state: GameState): number {
  return state.pace === 'life' ? LAPSE : 4;
}

const DEFS = new Map<string, ChainDef>();
const BY_EVENT = new Map<string, { chain: ChainDef; stage: string }>();

export function registerChains(defs: ChainDef[]): void {
  for (const def of defs) {
    DEFS.set(def.id, def);
    for (const [stage, spec] of Object.entries(def.stages)) BY_EVENT.set(spec.event.id, { chain: def, stage });
  }
}

export function chainDefs(): ChainDef[] {
  return [...DEFS.values()];
}

export function chainEvents(): DailyEvent[] {
  return chainDefs().flatMap((def) => Object.values(def.stages).map((s) => s.event));
}

export function isChainEvent(id: string): boolean {
  return BY_EVENT.has(id);
}

export function chainState(state: GameState): ChainState {
  const d = daily(state);
  if (!d.chains) d.chains = { active: [], history: [], ended: {}, streak: 0 };
  return d.chains;
}

export function activeChain(state: GameState, chain: string): ChainRun | undefined {
  return state.daily?.chains?.active.find((run) => run.chain === chain);
}

/** The run behind the stage on screen. */
export function runOf(state: GameState, chain: string): ChainRun {
  return activeChain(state, chain) ?? {
    chain, stage: '', origin: { event: '', choice: '' }, parent: { event: '', choice: '' },
    due: 0, expires: 0, started: termKey(state), data: {}, path: [],
  };
}

export function num(run: ChainRun, key: string): number {
  const value = run.data[key];
  return typeof value === 'number' ? value : 0;
}

export function str(run: ChainRun, key: string): string {
  const value = run.data[key];
  return typeof value === 'string' ? value : '';
}

/** The counter chain delays and cooldowns use. Life pace counts daily decisions; other paces count choices. */
export function chainClock(state: GameState): number {
  if (state.pace === 'life') return state.daily?.played ?? 0;
  return state.daily?.chainClock ?? state.beatIndex;
}

/** Whether a new run of this chain could start now. */
export function canStart(state: GameState, chain: string, replacing?: string): boolean {
  const def = DEFS.get(chain);
  if (!def || (state.pace !== 'life' && state.pace !== 'classic' && state.pace !== 'weekly')) return false;
  if (state.finale !== 'none' || state.death) return false;
  if (def.sameTerm && (state.time.focus === 'finals' || state.time.term === 'summer')) return false;
  const c = state.daily?.chains;
  if (!c) return true;
  const active = c.active.filter((run) => run.chain !== replacing);
  if (active.length >= MAX_ACTIVE) return false;
  if (active.some((run) => run.chain === chain || (def.group && DEFS.get(run.chain)?.group === def.group))) return false;
  const ended = c.ended[chain];
  const wait = state.pace === 'life' ? def.cooldown : Math.max(2, Math.round(def.cooldown / 3));
  return ended === undefined || chainClock(state) - ended >= wait;
}

function npcProblem(state: GameState, run: ChainRun): string | null {
  const npc = run.npc ? state.world.npcs[run.npc] : undefined;
  if (!npc || npc.gone || !npc.bond.contact) return 'npc-gone';
  if (npc.cast === 'friend' && !friendActive(state)) return 'npc-gone';
  if (!available(state, npc)) return 'npc-busy';
  return null;
}

/** Why a run's current stage cannot be shown, or null. */
export function stageProblem(state: GameState, run: ChainRun): string | null {
  const def = DEFS.get(run.chain);
  const stage = def?.stages[run.stage];
  if (!def || !stage) return 'unknown';
  if (def.sameTerm && run.started !== termKey(state)) return 'term-over';
  const whole = def.blocked?.(state, run);
  if (whole) return whole;
  const own = stage.blocked?.(state, run);
  if (own) return own;
  if (stage.needsNpc) {
    const npc = npcProblem(state, run);
    if (npc) return npc;
  }
  if (stage.session && !inSession(state)) return 'out-of-session';
  return null;
}

const WAITING = new Set(['npc-busy', 'out-of-session']);

function finish(state: GameState, run: ChainRun, outcome: string): void {
  const c = chainState(state);
  c.active = c.active.filter((r) => r !== run);
  c.ended[run.chain] = chainClock(state);
  c.history.push({ chain: run.chain, outcome, origin: run.origin, path: run.path, week: state.weeksLived });
  if (c.history.length > HISTORY) c.history.splice(0, c.history.length - HISTORY);
}

/** Applies a choice's effect on chains. Resolving a stage without a step ends that chain. */
export function stepChains(state: GameState, cause: ChainCause, step?: ChainStep): void {
  const here = BY_EVENT.get(cause.event);
  const current = here ? activeChain(state, here.chain.id) : undefined;
  const played = chainClock(state);
  if (current && here && current.stage === here.stage) {
    current.path.push(`${here.stage}:${cause.choice}`);
    if (!step || step.chain !== current.chain) {
      finish(state, current, step ? `to:${step.chain}` : cause.choice);
    } else {
      const def = here.chain;
      Object.assign(current.data, step.data);
      if (step.npc) current.npc = step.npc;
      const allowed = step.to && def.stages[here.stage]!.next?.includes(step.to);
      if (!allowed || current.path.length >= def.maxSteps) {
        finish(state, current, step.end ?? cause.choice);
      } else {
        current.stage = step.to!;
        current.parent = cause;
        current.due = played + scaledDelay(state, step.delay ?? 1);
        current.expires = current.due + lapseFor(state);
      }
      return;
    }
  }
  if (!step?.to || !canStart(state, step.chain)) return;
  const def = DEFS.get(step.chain)!;
  if (!def.entry.includes(step.to)) return;
  const due = played + scaledDelay(state, step.delay ?? 1);
  const run: ChainRun = {
    chain: def.id,
    stage: step.to,
    origin: cause,
    parent: cause,
    due,
    expires: due + lapseFor(state),
    started: termKey(state),
    ...(step.npc ? { npc: step.npc } : {}),
    data: { ...step.data },
    path: [],
  };
  const problem = stageProblem(state, run);
  if (problem && !WAITING.has(problem)) return;
  chainState(state).active.push(run);
}

/** The next due stage, after retiring runs that lapsed or no longer make sense. */
export function dueChain(state: GameState): { run: ChainRun; stage: ChainStage } | null {
  const c = state.daily?.chains;
  if (!c) return null;
  const played = chainClock(state);
  let found: { run: ChainRun; stage: ChainStage } | null = null;
  for (const run of [...c.active].sort((a, b) => a.due - b.due)) {
    if (played > run.expires) {
      finish(state, run, 'lapsed');
      continue;
    }
    const problem = stageProblem(state, run);
    if (problem && !WAITING.has(problem)) {
      finish(state, run, problem);
      continue;
    }
    if (!found && !problem && played >= run.due) found = { run, stage: DEFS.get(run.chain)!.stages[run.stage]! };
  }
  if (c.streak >= MAX_STREAK) return null;
  return found;
}

export function noteShown(state: GameState, chain: boolean): void {
  const c = state.daily?.chains;
  if (c) c.streak = chain ? c.streak + 1 : 0;
}

/** Checks that every declared transition exists. */
export function validateChains(): string[] {
  const errors: string[] = [];
  for (const def of chainDefs()) {
    for (const id of def.entry) if (!def.stages[id]) errors.push(`${def.id}: unknown entry ${id}`);
    for (const [id, stage] of Object.entries(def.stages)) {
      if (!stage.event.followUp) errors.push(`${def.id}.${id}: stage is not a follow-up`);
      for (const to of stage.next ?? []) if (!def.stages[to]) errors.push(`${def.id}.${id}: unknown next ${to}`);
    }
  }
  return errors;
}
