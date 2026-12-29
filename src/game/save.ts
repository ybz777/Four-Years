import { hasEvent, simSeed, worldSeed } from './engine';
import { activeSlot, writeSlot } from './slots';
import { AUTO_END_AFFECTION } from './friendship';
import type { CastRole, GameState } from './types';
import { emptyLife } from './week';
import { remark, t } from '../i18n/text';
import { termLabel, yearName } from './text';
import { emptyDaily } from './daily/state';
import { emptyPhone } from './npc/phone';
import { createWorld, syncCast } from './npc/world';
import { restoreRng } from './rng';

/** The storage key is unchanged from the starting commit so existing saves are found. */
export const SAVE_KEY = 'four-years-save-v1';
/** Malformed or unreadable saves are copied here instead of being deleted. */
export const BACKUP_KEY = 'four-years-save-backup';

export const SAVE_VERSION = 4;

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

/** The store saves, slots, and settings should use. */
export function saveStorage(): SaveStorage | null {
  return storage();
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
  if (version !== 1 && version !== 2 && version !== 3 && version !== SAVE_VERSION) return { error: `unsupported version ${String(version)}` };
  const problem = shapeProblem(raw);
  if (problem) return { error: problem };
  if ((version === 3 || version === SAVE_VERSION) && (!isObject(raw.life) || typeof raw.pace !== 'string')) return { error: 'missing weekly life' };
  if (version === SAVE_VERSION && (!isObject(raw.world) || !isObject(raw.phone))) return { error: 'missing social world' };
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
  if (version === 1 || version === 2) {
    migratedFrom = migratedFrom ?? (version as number);
    state.version = 3;
    state.pace = 'classic';
    state.simRng = simSeed(state.seed);
    state.week = null;
    state.life = emptyLife();
  }
  // → v4: the social world is created from the people already in the save.
  if (state.version !== SAVE_VERSION || !state.world || !state.phone) {
    migratedFrom = migratedFrom ?? (version as number);
    state.version = SAVE_VERSION;
    createWorld(state, restoreRng(worldSeed(state.seed)));
    state.phone = emptyPhone();
    syncCast(state);
  }
  remarkLegacyText(state);
  // Chain state is optional. Older lives keep playing and can start chains from here.
  if (!state.daily) state.daily = emptyDaily(state.seed);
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

/**
 * Saves written before localization hold plain English. Text that exactly matches a known
 * argument-free pattern becomes a language-neutral reference: job and club names then compare
 * equal to newly generated ones, and that text renders in the player's language. Anything else
 * (sentences with names or numbers in them) stays English. Idempotent.
 */
const TERM_WORD: Record<string, string> = { Fall: 'fall', Spring: 'spring', Summer: 'summer', Winter: 'winter' };
const YEAR_WORD: Record<string, number> = { Freshman: 1, Sophomore: 2, Junior: 3, Senior: 4 };

/** Old saves stored calendar labels as plain English, including the week number. */
function remarkDate(text: string): string {
  const plain = remark(text);
  if (plain !== text || text.includes('\uE000')) return plain;
  let match = /^(Fall|Spring|Summer|Winter) · Week (\d+)$/.exec(text);
  if (match) return t`${termLabel(TERM_WORD[match[1]!]!)} · Week ${Number(match[2])}`;
  match = /^(Freshman|Sophomore|Junior|Senior) · (Fall|Spring|Summer|Winter) · Week (\d+)$/.exec(text);
  if (match) return t`${yearName(YEAR_WORD[match[1]!]!)} · ${termLabel(TERM_WORD[match[2]!]!)} · Week ${Number(match[3])}`;
  match = /^(Freshman|Sophomore|Junior|Senior) (Fall|Spring|Summer|Winter)$/.exec(text);
  if (match) return `${yearName(YEAR_WORD[match[1]!]!)} ${termLabel(TERM_WORD[match[2]!]!)}`;
  return text;
}

function remarkLegacyText(state: GameState): void {
  const fix = (text: string | null | undefined) => (typeof text === 'string' ? remark(text) : text);
  if (state.job) state.job.title = remark(state.job.title);
  state.jobsHeld = state.jobsHeld.map(remark);
  state.clubs = state.clubs.map(remark);
  for (const internship of state.internships) {
    internship.title = remark(internship.title);
    internship.org = remark(internship.org);
  }
  state.time.label = remarkDate(state.time.label);
  if (state.week) for (const turn of state.week.turns) turn.label = remarkDate(turn.label);
  if (state.life?.report) state.life.report.label = remarkDate(state.life.report.label);
  for (const term of state.terms ?? []) term.label = remarkDate(term.label);
  for (const memory of state.memories) {
    memory.text = remark(memory.text);
    memory.yearLabel = remark(memory.yearLabel);
  }
  for (const role of ROLES) state.cast[role].memories = state.cast[role].memories.map(remark);
  state.housing.building = remark(state.housing.building);
  state.housing.company = fix(state.housing.company) ?? null;
  state.housing.slogan = fix(state.housing.slogan) ?? null;
  state.banner = fix(state.banner) ?? null;
  state.upkeepNote = fix(state.upkeepNote) ?? null;
  if (state.outcome) {
    state.outcome.title = remark(state.outcome.title);
    state.outcome.text = remark(state.outcome.text);
    state.outcome.deltas = state.outcome.deltas.map(remark);
  }
}

function storage(): SaveStorage | null {
  if (installed) return installed;
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

function recoverAutosave(store: SaveStorage, key: string, raw: string): LoadResult | null {
  let broken = false;
  try {
    const parsed: unknown = JSON.parse(raw);
    broken = 'error' in migrate(parsed);
  } catch {
    broken = true;
  }
  if (!broken) return null;
  const backupKey = key === SAVE_KEY ? 'four-years-autosave-1' : `four-years-autosave-${key.slice(-1)}`;
  const backup = store.getItem(backupKey);
  if (!backup) return null;
  try {
    const result = migrate(JSON.parse(backup));
    if ('error' in result) return null;
    store.setItem(BACKUP_KEY, raw);
    store.setItem(key, backup);
    return { status: 'loaded', state: result.state, migratedFrom: result.migratedFrom };
  } catch {
    return null;
  }
}

function activeKey(): string {
  try {
    const n = Number(storage()?.getItem('four-years-active-slot'));
    if (n === 2 || n === 3) return `four-years-save-slot-${n}`;
  } catch {
    // Fall through to the original key.
  }
  return SAVE_KEY;
}

/**
 * Write a value without destroying the previous one if the write fails.
 * The temporary key is verified before it replaces the live key.
 */
export function writeAtomic(key: string, value: string): boolean {
  const s = storage();
  if (!s) return false;
  const temp = `${key}.writing`;
  const previous = s.getItem(key);
  try {
    s.setItem(temp, value);
    if (s.getItem(temp) !== value) throw new Error('save verify failed');
    s.setItem(key, value);
    if (s.getItem(key) !== value) throw new Error('save verify failed');
    s.removeItem(temp);
    return true;
  } catch {
    try {
      if (previous !== null) s.setItem(key, previous);
      s.removeItem(temp);
    } catch {
      // The previous value is the recovery copy kept by the caller.
    }
    return false;
  }
}

export function saveGame(state: GameState, kind: 'manual' | 'auto' = 'auto'): boolean {
  return writeSlot(activeSlot(), state, kind);
}

/** Loads, migrates, and validates the saved game. Unreadable saves are backed up, never deleted. */
export function loadGameResult(): LoadResult {
  const store = storage();
  if (!store) return { status: 'none', state: null };
  const key = activeKey();
  const raw = store.getItem(key);
  if (!raw) return { status: 'none', state: null };
  const recovered = recoverAutosave(store, key, raw);
  if (recovered) return recovered;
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
  storage()?.removeItem(activeKey());
}
