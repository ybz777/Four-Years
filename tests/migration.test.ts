import { beforeEach, describe, expect, it } from 'vitest';
import { BACKUP_KEY, loadGameResult, migrate, SAVE_KEY, SAVE_VERSION, saveGame } from '../src/game/save';
import type { GameState } from '../src/game/types';
import saveV1 from './fixtures/save-v1.json';
import { MemoryStorage, plain, playToEnd } from './helpers';

/** A genuine save written by the starting commit (four-years-project-start), mid-Year 2. */
const ORIGINAL = structuredClone(saveV1) as Record<string, any>;
const FIXTURE = JSON.stringify(saveV1);

let store: MemoryStorage;
beforeEach(() => {
  store = new MemoryStorage();
  (globalThis as { localStorage?: Storage }).localStorage = store;
});

function loadRaw(raw: string) {
  store.setItem(SAVE_KEY, raw);
  return loadGameResult();
}

describe('Save migration v1 → v2', () => {
  it('the fixture really is a version 1 save from the starting commit', () => {
    expect(ORIGINAL.version).toBe(1);
    expect(ORIGINAL.character.origin).toBeUndefined();
    expect(ORIGINAL.cast.friend.status).toBeUndefined();
    expect(ORIGINAL.time.year).toBe(2);
    expect(ORIGINAL.job).not.toBeNull();
    expect(ORIGINAL.debt).toBeGreaterThan(0);
    expect(ORIGINAL.queue.length).toBeGreaterThan(0);
  });

  it('preserves existing progress', () => {
    const result = loadRaw(FIXTURE);
    expect(result.status).toBe('loaded');
    if (result.status !== 'loaded') return;
    const state = result.state;
    expect(result.migratedFrom).toBe(1);
    for (const key of [
      'seed', 'rng', 'phase', 'beatIndex', 'time', 'money', 'debt', 'gpa', 'credits', 'qualityPoints', 'termScore',
      'terms', 'probation', 'housing', 'job', 'jobsHeld', 'stage', 'seen', 'recent', 'queue', 'currentEventId',
      'memories', 'internships', 'projects', 'applications', 'interviews', 'stats', 'clubs', 'ties',
    ]) {
      // Known English text may come back as a language-neutral reference; it renders identically.
      expect(plain((state as unknown as Record<string, unknown>)[key]), key).toEqual(ORIGINAL[key]);
    }
    expect(state.flags).toEqual(ORIGINAL.flags);
    expect(state.character).toEqual({ ...ORIGINAL.character, origin: 'custom' });
    for (const role of ['roommate', 'friend', 'network', 'interest', 'mentor'] as const) {
      const { status, ...rest } = state.cast[role];
      expect(plain(rest), role).toEqual(ORIGINAL.cast[role]);
      expect(status, role).toBe('active');
    }
  });

  it('initializes new fields with documented defaults', () => {
    const result = loadRaw(FIXTURE);
    if (result.status !== 'loaded') throw new Error('not loaded');
    expect(result.state.version).toBe(SAVE_VERSION);
    expect(result.state.pace).toBe('classic');
    expect(result.state.week).toBeNull();
    expect(result.state.life.lastPlan).toBeNull();
    expect(result.state.character.origin).toBe('custom');
    expect(result.state.flags.friendEndedBeat).toBeUndefined();
  });

  it('initializes friendship status from existing affection (≤ −40 → Ended)', () => {
    for (const [affection, status] of [[-45, 'ended'], [-40, 'ended'], [-39, 'active']] as const) {
      const raw = structuredClone(ORIGINAL);
      raw.cast.friend.affection = affection;
      const result = migrate(raw);
      if ('error' in result) throw new Error(result.error);
      expect(result.state.cast.friend.status, String(affection)).toBe(status);
      expect(result.state.flags.friendEndedBeat).toBe(status === 'ended' ? ORIGINAL.beatIndex : undefined);
      expect(result.state.cast.friend.affection).toBe(affection);
    }
  });

  it('the migrated game continues through gameplay to an ending', () => {
    const result = loadRaw(FIXTURE);
    if (result.status !== 'loaded') throw new Error('not loaded');
    const end = playToEnd(result.state);
    expect(['ending', 'dead']).toContain(end.phase);
    expect(end.ending).not.toBeNull();
    expect(end.beatIndex).toBeGreaterThan(ORIGINAL.beatIndex);
  });

  it('backs up malformed saves instead of deleting them', () => {
    const cases: [string, string][] = [
      ['{not json', 'not valid JSON'],
      [JSON.stringify({ ...ORIGINAL, character: undefined }), 'missing character'],
      [JSON.stringify({ ...ORIGINAL, version: 99 }), 'unsupported version 99'],
      [JSON.stringify({ ...ORIGINAL, cast: { ...ORIGINAL.cast, friend: undefined } }), 'missing friend'],
    ];
    for (const [raw, reason] of cases) {
      store.clear();
      const result = loadRaw(raw);
      expect(result.status).toBe('unreadable');
      if (result.status === 'unreadable') expect(result.reason).toContain(reason);
      expect(store.getItem(BACKUP_KEY)).toBe(raw);
      expect(store.getItem(SAVE_KEY)).toBe(raw);
    }
  });

  it('an unknown current event falls back safely instead of crashing', () => {
    const raw = structuredClone(ORIGINAL);
    raw.phase = 'play';
    raw.currentEventId = 'event-that-was-removed';
    const result = migrate(raw);
    if ('error' in result) throw new Error(result.error);
    expect(result.state.currentEventId).toBe('fallback-week');
  });

  it('round-trips a current (v2) save unchanged', () => {
    const first = loadRaw(FIXTURE);
    if (first.status !== 'loaded') throw new Error('not loaded');
    saveGame(first.state);
    const second = loadGameResult();
    expect(second.status).toBe('loaded');
    if (second.status === 'loaded') {
      expect(second.migratedFrom).toBeNull();
      expect(second.state).toEqual(first.state as GameState);
    }
  });
});
