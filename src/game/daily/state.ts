import type { Rng } from '../rng';
import type { GameEvent } from '../events/types';
import type { MemoryKind, Npc } from '../npc/types';
import { npcFirst } from '../npc/generate';
import { contacts, npcFree } from '../npc/world';
import { friendActive } from '../friendship';
import type { ActivityId, CastRole, GameState, SlotId } from '../types';
import { currentTurn, SLOTS, unavailable } from '../week';

/** How one daily choice shapes the rest of the week and the people in it. */
export interface DailyAction {
  /** Activities the choice commits the week to. */
  focus?: ActivityId[];
  /** NPC id the player spends time with. */
  with?: string;
  skip?: boolean;
  quit?: boolean;
  /** An unmet person becomes a phone contact. */
  meet?: string;
  bond?: {
    npc: string;
    affection: number;
    trust?: number;
    memory?: string;
    kind?: MemoryKind;
    slight?: boolean;
    reveal?: boolean;
  };
  invite?: { id: number; accept: boolean };
  /** Answers a waiting text from this NPC. */
  reply?: { npc: string; line: string };
  /** A second decision in the same week. */
  next?: string;
  /** A lasting circumstance later events can read. */
  mark?: string;
  /** Clears this term's absences. */
  forgive?: boolean;
  /** Starts, advances, or ends an event chain. */
  chain?: import('./chains').ChainStep;
}

export interface DailyScene {
  npc?: string;
  invite?: number;
  variant: number;
  /** Turns this decision covers. */
  span: number;
  /** Choices already made earlier in this same week. */
  carried: DailyAction[];
  next?: string;
  /** Index of the turn this decision lived, shown on its outcome. */
  lived?: number;
}

export type Habit = 'study' | 'social' | 'work' | 'rest';

export interface DailyState {
  rng: number;
  recent: string[];
  counts: Record<string, number>;
  scene: DailyScene | null;
  absences: number;
  absenceTerm: string;
  overwork: number;
  habits: Record<Habit, number>;
  marks: string[];
  /** Daily decisions made so far. */
  played: number;
  /** Running and finished event chains; absent in older saves. */
  chains?: import('./chains').ChainState;
  /** Last variant shown for each scene, so it is not repeated next time. */
  variants?: Record<string, number>;
  /** Daily decision index at which each scene last appeared. */
  last?: Record<string, number>;
  /** People recently featured in scenes. */
  featured?: string[];
  /** How often each story event has appeared, and on which beat. */
  story?: Record<string, { count: number; beat: number }>;
  /** Choices made on classic and weekly paces, used as the chain clock. */
  chainClock?: number;
  /** A story event waiting while a due chain is shown first. */
  heldEvent?: string;
}

export interface DailyEvent extends GameEvent {
  /** Weight in the current situation; 0 means unavailable. */
  odds: (state: GameState) => number;
  /** Chooses who the scene is about. Null means nobody fits. */
  cast?: (state: GameState, rng: Rng) => { npc?: string; invite?: number } | null;
  variants?: number;
  /** Picks a variant for the situation instead of drawing one at random. */
  pickVariant?: (state: GameState, rng: Rng) => number;
  /** Daily decisions that must pass before this scene can return. */
  cooldown?: number;
  /** Only reachable as a follow-up. */
  followUp?: boolean;
}

export function dailySeed(seed: number): number {
  return (seed ^ 0x165667b1) >>> 0 || 1;
}

export function emptyDaily(seed: number): DailyState {
  return {
    rng: dailySeed(seed),
    recent: [],
    counts: {},
    scene: null,
    absences: 0,
    absenceTerm: '',
    overwork: 0,
    habits: { study: 0, social: 0, work: 0, rest: 0 },
    marks: [],
    played: 0,
  };
}

export function daily(state: GameState): DailyState {
  if (!state.daily) state.daily = emptyDaily(state.seed);
  return state.daily;
}

export function termKey(state: GameState): string {
  return `${state.time.year}-${state.time.term}`;
}

export function absences(state: GameState): number {
  const d = state.daily;
  return d && d.absenceTerm === termKey(state) ? d.absences : 0;
}

export function marked(state: GameState, mark: string): boolean {
  return state.daily?.marks.includes(mark) ?? false;
}

export function inSession(state: GameState): boolean {
  return currentTurn(state)?.inSession ?? state.time.term !== 'summer';
}

export function variant(state: GameState): number {
  return state.daily?.scene?.variant ?? 0;
}

export function sceneNpc(state: GameState): Npc {
  const id = state.daily?.scene?.npc;
  return (id && state.world.npcs[id]) || state.world.npcs['cast:roommate'] || Object.values(state.world.npcs)[0]!;
}

export function sceneName(state: GameState): string {
  return npcFirst(sceneNpc(state));
}

export function castNpcOf(state: GameState, role: CastRole): Npc {
  return state.world.npcs[`cast:${role}`]!;
}

/** The first slot this week in which the player could see this person. */
export function freeSlot(state: GameState, npc: Npc, taken: Set<SlotId> = new Set()): SlotId | null {
  const session = inSession(state);
  for (const slot of SLOTS) {
    if (taken.has(slot.id)) continue;
    if (npc.cast) {
      if (!unavailable(state, npc.cast, slot)) return slot.id;
    } else if (npcFree(state, npc, slot.id, session)) {
      return slot.id;
    }
  }
  return null;
}

export function available(state: GameState, npc: Npc | undefined): npc is Npc {
  return Boolean(npc && npc.bond.contact && !npc.gone && freeSlot(state, npc));
}

/** People the player knows and could spend an ordinary evening with. */
export function peers(state: GameState, opts: { free?: boolean; generated?: boolean } = {}): Npc[] {
  return contacts(state).filter((npc) => {
    if (npc.cast === 'mentor' || npc.cast === 'network' || npc.cast === 'interest') return false;
    if (npc.cast === 'friend' && !friendActive(state)) return false;
    if (opts.generated && npc.cast) return false;
    if (opts.free !== false && !freeSlot(state, npc)) return false;
    return true;
  });
}

export function home(state: GameState): 'dorm' | 'apartment' {
  return state.housing.kind === 'apartment' ? 'apartment' : 'dorm';
}
