import { hasEvent, simSeed } from './engine';
import { AUTO_END_AFFECTION } from './friendship';
import type { CastRole, GameState } from './types';
import { emptyLife } from './week';

/** The storage key is unchanged from the starting commit so existing saves are found. */
export const SAVE_KEY = 'four-years-save-v1';
/** Malformed or unreadable saves are copied here instead of being deleted. */
export const BACKUP_KEY = 'four-years-save-backup';

export const SAVE_VERSION = 3;

/**
 * Where saves live. The browser build uses `localStorage`; a desktop shell can install a
 * file-backed store with `setSaveStorage` before the app renders.
 */
export interface SaveStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

let installed: SaveStorage | null = null;

export function setSaveStorage(store: SaveStorage | null): void {
  installed = store;
}

const ROLES: CastRole[] = ['roommate', 'friend', 'network', 'interest', 'mentor'];

export type LoadResult =
  | { status: 'none'; state: null }
  | { status: 'loaded'; state: GameState; migratedFrom: number | null }
  | { status: 'unreadable'; state: null; reason: string };

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Why a parsed save cannot be used, or null if its shape is sound. */
function shapeProblem(data: Record<string, unknown>): string | null {
  const character = data.character;
  if (!isObject(character)) return 'missing character';
  if (typeof character.name !== 'string' || !Array.isArray(character.traitIds)) return 'malformed character';
  if (typeof character.backgroundId !== 'string') return 'missing background';
  const time = data.time;
  if (!isObject(time) || typeof time.year !== 'number' || typeof time.term !== 'string') return 'missing time';
  if (!isObject(data.stats)) return 'missing stats';
  if (typeof data.money !== 'number' || typeof data.debt !== 'number') return 'missing money';
  if (typeof data.beatIndex !== 'number' || typeof data.rng !== 'number') return 'missing progress';
  if (typeof data.phase !== 'string' || typeof data.currentEventId !== 'string') return 'missing current event';
  for (const key of ['seen', 'recent', 'queue', 'memories', 'terms', 'internships', 'jobsHeld', 'clubs', 'lastCategories']) {
    if (!Array.isArray(data[key])) return `missing ${key}`;
  }
  if (!isObject(data.flags)) return 'missing flags';
  if (!isObject(data.housing)) return 'missing housing';
  const cast = data.cast;
  if (!isObject(cast)) return 'missing cast';
  for (const role of ROLES) {
    const person = cast[role];
    if (!isObject(person) || typeof person.affection !== 'number' || typeof person.trust !== 'number') {
      return `missing ${role}`;
    }
  }
  return null;
}

/**
 * Converts parsed save data into a current (version 3) GameState, or explains why it cannot.
 * Version 1 and 2 saves gain the weekly-life fields with `pace = 'classic'`.
 * Version 1 saves come from the starting commit and gain the new fields with defaults:
 * - `character.origin = 'custom'` (older characters were all built in the existing editor);
 * - every `Person.status = 'active'`, except a friend whose affection is already at or below
 *   the automatic-ending threshold, who becomes 'ended' with `flags.friendEndedBeat = beatIndex`.
 * All existing progress (money, debt, GPA, time, choices, relationships, memories) is copied unchanged.
 */
export function migrate(raw: unknown): { state: GameState; migratedFrom: number | null } | { error: string } {
  if (!isObject(raw)) return { error: 'not an object' };
  const version = raw.version;
  if (version !== 1 && version !== 2 && version !== SAVE_VERSION) return { error: `unsupported version ${String(version)}` };
  const problem = shapeProblem(raw);
  if (problem) return { error: problem };
  if (version === SAVE_VERSION && (!isObject(raw.life) || typeof raw.pace !== 'string')) return { error: 'missing weekly life' };
  const state = structuredClone(raw) as unknown as GameState;
  let migratedFrom: number | null = null;

  if (version === 1) {
    migratedFrom = 1;
    state.character.origin = 'custom';
    for (const role of ROLES) {
      const person = state.cast[role];
      person.status = role === 'friend' && person.affection <= AUTO_END_AFFECTION ? 'ended' : 'active';
    }
    if (state.cast.friend.status === 'ended') state.flags.friendEndedBeat = state.beatIndex;
  }

  // v1/v2 → v3: earlier lives keep the classic pacing they were started with.
  if (version !== SAVE_VERSION) {
    migratedFrom = migratedFrom ?? (version as number);
    state.version = SAVE_VERSION;
    state.pace = 'classic';
    state.simRng = simSeed(state.seed);
    state.week = null;
    state.life = emptyLife();
  }
  if (state.phase === 'week' && !state.week) {
    return { error: 'week in progress without a schedule' };
  }

  // An event that no longer exists must not crash rendering; continue from a neutral week.
  const scripted = state.currentEventId === 'dismissal-letter';
  if ((state.phase === 'play' || state.phase === 'outcome') && !scripted && !hasEvent(state.currentEventId)) {
    state.currentEventId = 'fallback-week';
    state.phase = 'play';
    state.outcome = null;
  }
  return { state, migratedFrom };
}

function storage(): SaveStorage | null {
  if (installed) return installed;
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

export function saveGame(state: GameState): void {
  storage()?.setItem(SAVE_KEY, JSON.stringify(state));
}

/** Loads, migrates, and validates the saved game. Unreadable saves are backed up, never deleted. */
export function loadGameResult(): LoadResult {
  const store = storage();
  if (!store) return { status: 'none', state: null };
  const raw = store.getItem(SAVE_KEY);
  if (!raw) return { status: 'none', state: null };
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    store.setItem(BACKUP_KEY, raw);
    return { status: 'unreadable', state: null, reason: 'the save is not valid JSON' };
  }
  const result = migrate(parsed);
  if ('error' in result) {
    store.setItem(BACKUP_KEY, raw);
    return { status: 'unreadable', state: null, reason: result.error };
  }
  return { status: 'loaded', state: result.state, migratedFrom: result.migratedFrom };
}

export function loadGame(): GameState | null {
  return loadGameResult().state;
}

export function clearGame(): void {
  storage()?.removeItem(SAVE_KEY);
}
