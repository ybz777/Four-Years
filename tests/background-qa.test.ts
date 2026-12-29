import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { autoChoice } from '../src/game/auto';
import { rollLife } from '../src/game/create';
import { emptyDaily } from '../src/game/daily/state';
import { choose, continueGame, getEvent, hasEvent, startGame } from '../src/game/engine';
import { seasonFor } from '../src/game/locations';
import { migrate } from '../src/game/save';
import {
  BACKDROPS, backdropContext, cooldown, EXPANSION_BACKDROPS, fit, graduationContext, MEMORY_SIZE, ORIGINAL_BACKDROPS,
  parseMemories, parseMemory, pickBackdrop, rememberBackdrop, servesLocation, storeMemory, type BackdropContext, type BackdropMemory,
} from '../src/game/scenes';
import type { GameState, LocationId } from '../src/game/types';
import { firstSafeChoice, mustChoose, stateAt } from './helpers';

/** A staged scene for checking one assignment. */
function staged(event: string, location: LocationId, o: { beat?: number; variant?: number; seed?: number; edit?: (s: GameState) => void } = {}): BackdropContext {
  const s = stateAt(o.seed ?? 5, o.beat ?? 1, (st) => {
    st.currentEventId = event;
    st.sceneLocation = location;
    st.sceneWeather = 'clear';
    st.daily = emptyDaily(st.seed);
    st.daily.scene = { variant: o.variant ?? 0, span: 1, carried: [] };
    o.edit?.(st);
  });
  return backdropContext(s, getEvent(event).categories[0]);
}
const pick = (c: BackdropContext, recent?: string[]) => pickBackdrop(c, recent).id;

function jpegSize(file: string): [number, number] {
  const b = readFileSync(file);
  for (let i = 2; i < b.length - 9; i += 2 + b.readUInt16BE(i + 2)) {
    if (b[i + 1] === 0xc0 || b[i + 1] === 0xc2) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)];
  }
  return [0, 0];
}

const LOCATIONS: LocationId[] = [
  'quad', 'dorm', 'library', 'lecture', 'dining', 'store', 'apartment',
  'career', 'party', 'street', 'cafe', 'graduation', 'clinic', 'office', 'bus',
];

describe('Background selection QA', () => {
  it('keeps every location on its own painting and ships that file', () => {
    for (const location of LOCATIONS) {
      const picked = pickBackdrop({ location, season: 'fall', weather: 'clear', seed: 11 });
      expect(picked.location).toBe(location);
      expect(existsSync(`public${picked.src}`), picked.src).toBe(true);
    }
  });

  it('does not send classroom, housing, career, or party scenes to another category', () => {
    const cases: Array<[BackdropContext, string]> = [
      [{ location: 'lecture', season: 'fall', weather: 'clear', category: 'academic', seed: 2 }, 'classroom'],
      [{ location: 'dorm', season: 'winter', weather: 'snow', seed: 2 }, 'housing'],
      [{ location: 'career', season: 'spring', weather: 'rain', category: 'career', seed: 2 }, 'career'],
      [{ location: 'party', season: 'fall', weather: 'night', category: 'social', seed: 2 }, 'social'],
    ];
    for (const [c, group] of cases) {
      for (let seed = 0; seed < 40; seed += 1) {
        const b = pickBackdrop({ ...c, seed });
        expect(b.location).toBe(c.location);
        expect(['original', group]).toContain(b.group);
      }
    }
  });

  it('keeps the graduation painting for ceremony and diploma moments', () => {
    const ceremony = pickBackdrop({ location: 'graduation', season: 'spring', weather: 'golden', moment: 'ceremony', seed: 1 });
    const diploma = pickBackdrop({ location: 'graduation', season: 'spring', weather: 'golden', moment: 'diploma', seed: 1 });
    expect(ceremony.id).toBe('graduation');
    expect(diploma.id).toBe('graduation');
  });

  it('falls back to the location painting when a requested file is missing from the registry', () => {
    const picked = pickBackdrop(
      { location: 'lecture', season: 'fall', weather: 'clear', event: 'daily-exam', seed: 5 },
      undefined,
      BACKDROPS,
    );
    expect(picked.location).toBe('lecture');
    expect(existsSync(`public${picked.src}`)).toBe(true);
  });

  it('uses season and weather tags when a matching painting is registered', () => {
    const registry = [
      { id: 'quad', src: '/art/places/quad.jpg', location: 'quad' as const, outdoor: true },
      { id: 'quad-winter', src: '/art/places/quad.jpg', location: 'quad' as const, seasons: ['winter' as const], outdoor: true },
      { id: 'quad-rain', src: '/art/places/quad.jpg', location: 'quad' as const, weather: ['rain' as const], outdoor: true },
    ];
    expect(pickBackdrop({ location: 'quad', season: 'winter', weather: 'snow', seed: 3 }, undefined, registry).id).toBe('quad-winter');
    expect(pickBackdrop({ location: 'quad', season: 'fall', weather: 'rain', seed: 3 }, undefined, registry).id).toBe('quad-rain');
    expect(pickBackdrop({ location: 'quad', season: 'fall', weather: 'clear', seed: 3 }, undefined, registry).id).toBe('quad');
  });

  it('keeps a played life on paintings that match each scene location', () => {
    let state = startGame({ ...rollLife(19), pace: 'life' });
    const seen: string[] = [];
    for (let step = 0; step < 24 && state.phase !== 'ending' && state.phase !== 'dead'; step += 1) {
      if (state.phase === 'play') {
        const context = backdropContext(state);
        const picked = pickBackdrop(context, seen);
        expect(servesLocation(picked, context)).toBe(true);
        expect(existsSync(`public${picked.src}`), picked.src).toBe(true);
        seen.push(picked.id);
        state = mustChoose(state, firstSafeChoice(state));
      } else {
        state = continueGame(state);
      }
    }
    expect(seasonFor(state.time.term, state.time.week)).toBeTruthy();
    expect(seen.length).toBeGreaterThan(4);
  });
});

describe('Background expansion', () => {
  it('registers every shipped painting once, at 1280×720', () => {
    const ids = BACKDROPS.map((b) => b.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ORIGINAL_BACKDROPS.map((b) => b.id).sort()).toEqual([...LOCATIONS].sort());
    const files = readdirSync('public/art/places').map((f) => `/art/places/${f}`).sort();
    expect(BACKDROPS.map((b) => b.src).sort()).toEqual(files);
    const counts: Record<string, number> = {};
    for (const b of EXPANSION_BACKDROPS) {
      counts[b.group!] = (counts[b.group!] ?? 0) + 1;
      expect(jpegSize(`public${b.src}`), b.id).toEqual([1280, 720]);
      expect(readFileSync(`public${b.src}`).length, b.id).toBeLessThan(600_000);
    }
    expect(counts).toEqual({ classroom: 10, housing: 10, campus: 12, library: 8, social: 8, career: 6, romance: 6, special: 6 });
  });

  it('only names events that exist', () => {
    const tags = new Set(['evening', 'sunset', 'exam-season', 'exam-class', 'results', 'early-term', 'orientation', 'holiday', 'festival', 'club-inside', 'club-outside', 'fair', 'lobby', 'pub', 'games', 'adult', 'under-21', 'fall', 'winter', 'snow', 'rain', 'golden', 'graduation-hall', 'winter-break', 'dorm-party']);
    for (const b of BACKDROPS) {
      for (const cue of [...(b.cues ?? []), ...(b.fixed ?? []), ...(b.favors ?? [])]) {
        if (tags.has(cue) || cue === 'week-planner' || /^(major|date):/.test(cue)) continue;
        expect(hasEvent(cue.split('#')[0]!), `${b.id}: ${cue}`).toBe(true);
      }
      if (b.hosts) expect(Boolean(b.cues || b.fixed), b.id).toBe(true);
    }
  });

  it('gives important scenes their own paintings', () => {
    expect(pick(staged('move-in', 'dorm', { beat: 0 }))).toBe('dorm-shared');
    expect(['career', 'career-fair']).toContain(pick(staged('career-fair', 'career')));
    expect(['career', 'career-fair']).toContain(pick(staged('daily-career-fair', 'career', { beat: 9 })));
    expect(pick(staged('daily-career-interview', 'office', { beat: 9 }))).toBe('career-interview');
    expect(pick(staged('career-center', 'office'))).toBe('career-center');
    expect(pick(staged('office-hours', 'office'))).toBe('office');
    expect(pick(staged('future-leaders', 'career'))).toBe('career-network');
    expect(pick(staged('daily-tired-exam', 'lecture', { beat: 2 }))).toBe('lecture-exam');
    expect(pick(staged('finals-night', 'library', { beat: 3, edit: (s) => { s.sceneWeather = 'night'; } }))).toBe('library-night');
    expect(pick(staged('awkward-date', 'cafe'))).toBe('romance-cafe');
    expect(pick(staged('daily-romance-after', 'street', { edit: (s) => { s.sceneWeather = 'night'; } }))).toMatch(/^romance-/);
    expect(pick(staged('daily-club-meeting', 'lecture'))).toBe('social-club');
    expect(pick(staged('club-fair', 'quad'))).toBe('social-org');
    expect(pick(staged('daily-party-night', 'party', { variant: 2 }))).toBe('social-gamenight');
    expect(pick(staged('daily-drift', 'quad', { beat: 0 }))).toBe('event-orientation');
    expect(pick(staged('daily-club', 'quad', { beat: 5 }))).toBe('event-springfest');
    expect(pick(staged('daily-break', 'street', { beat: 4 }))).toMatch(/^(event-holiday|quad-winter)$/);
    expect(pick(staged('ceremony', 'graduation', { beat: 30 }))).toBe('graduation-ceremony');
    const atParty: BackdropContext = { location: 'quad', season: 'fall', weather: 'clear', seed: 2, cues: ['daily-meet#party'] };
    expect(pick(atParty, ['party-house'])).toBe('party-house');
    expect(pick(atParty, ['party-dorm'])).toBe('party-dorm');
    for (let seed = 0; seed < 20; seed += 1) expect(pick(staged('daily-romance-part', 'cafe', { seed }))).toMatch(/^romance-(walk|bench|river)$/);
  });

  it('follows season, weather, major, and age', () => {
    const overcast = (s: GameState) => { s.sceneWeather = 'overcast'; };
    for (let seed = 1; seed < 60; seed += 1) {
      expect(['quad', 'quad-rain']).toContain(pick(staged('morning', 'quad', { beat: 9, seed, edit: (s) => { s.sceneWeather = 'rain'; } })));
      expect(['quad', 'quad-winter']).toContain(pick(staged('morning', 'quad', { beat: 12, seed, edit: overcast })));
      expect(pick(staged('morning', 'quad', { beat: 15, seed, edit: overcast }))).not.toMatch(/autumn|spring|winter|rain/);
      expect(pick(staged('daily-meet', 'lecture', { seed, edit: (s) => { s.character.majorId = 'history'; } }))).not.toMatch(/studio|cs|lab/);
      expect(pick(staged('daily-hangout', 'cafe', { beat: 9, seed }))).not.toBe('party-pub');
    }
  });

  it('steps through two different graduation paintings in the ending', () => {
    for (const run of [4, 7]) {
      const a = pickBackdrop(graduationContext('ceremony', run));
      const b = pickBackdrop(graduationContext('diploma', run));
      expect([a.location, b.location]).toEqual(['graduation', 'graduation']);
      expect(a.id).not.toBe(b.id);
      expect(pick(graduationContext('diploma', run))).toBe(b.id);
    }
  });

  it('rotates through a location even when other scenes come between', () => {
    const c: BackdropContext = { location: 'apartment', season: 'fall', weather: 'clear', seed: 3, run: 3 };
    const size = BACKDROPS.filter((b) => fit(b, c) !== null).length;
    const seen: string[] = [];
    const dorms: string[] = [];
    let memory: BackdropMemory | null = null;
    for (let i = 0; i < 30; i += 1) {
      const r = rememberBackdrop(memory, { ...c, seed: i, location: i % 2 ? 'dorm' : 'apartment' });
      memory = r.memory;
      (i % 2 ? dorms : seen).push(r.backdrop.id);
    }
    for (const [list, n] of [[seen, size], [dorms, 5]] as const) {
      list.forEach((id, i) => expect(list.slice(Math.max(0, i - cooldown(n)), i)).not.toContain(id));
    }
  });

  it('rests a lone specialist so it does not alternate with one neighbor', () => {
    const reg = [
      { id: 'snow', src: 's', location: 'quad' as const, seasons: ['winter' as const] },
      ...['a', 'b', 'c'].map((id) => ({ id, src: id, location: 'quad' as const })),
    ];
    const seen: string[] = [];
    for (let i = 0; i < 12; i += 1) seen.push(pickBackdrop({ location: 'quad', season: 'winter', weather: 'clear', seed: 1 }, seen, reg).id);
    expect(seen[0]).toBe('snow');
    expect(new Set(seen).size).toBe(4);
    seen.slice(1).forEach((id, i) => expect(id).not.toBe(seen[i]));
  });

  it('falls back to a general painting when a small category has nothing that fits', () => {
    const reg = BACKDROPS.filter((b) => b.group === 'original' || b.id === 'lecture-exam');
    expect(pickBackdrop(staged('meet-someone', 'lecture'), undefined, reg).id).toBe('lecture');
    expect(pickBackdrop({ location: 'cafe', season: 'fall', weather: 'clear', seed: 1 }, undefined, []).src).toBe('/art/places/cafe.jpg');
  });

  it('keeps the same painting across save and load', () => {
    let state = startGame({ ...rollLife(33), pace: 'life' });
    let memory: BackdropMemory | null = null;
    for (let i = 0; i < 12; i += 1) {
      memory = rememberBackdrop(memory, backdropContext(state)).memory;
      const after = mustChoose(state, firstSafeChoice(state));
      expect(rememberBackdrop(memory, backdropContext(after)).memory).toBe(memory);
      state = continueGame(after);
    }
    const loaded = migrate(JSON.parse(JSON.stringify(state)));
    if ('error' in loaded) throw new Error(loaded.error);
    const r = rememberBackdrop(memory, backdropContext(state));
    const restored = rememberBackdrop(parseMemory(JSON.stringify(r.memory)), backdropContext(loaded.state));
    expect(restored.backdrop.id).toBe(r.backdrop.id);
    expect(pick(backdropContext(loaded.state))).toBe(pick(backdropContext(state)));
    expect(rememberBackdrop(r.memory, { ...backdropContext(state), run: state.seed + 1 }).memory.recent).toEqual([]);
    expect(parseMemory('{bad')).toBeNull();
    const other = rememberBackdrop(null, { ...backdropContext(state), run: state.seed + 1 }).memory;
    const kept = parseMemories(JSON.stringify(storeMemory(storeMemory([], r.memory), other)));
    expect(kept.find((m) => m.run === state.seed)).toEqual(r.memory);
    expect(parseMemories('{bad')).toEqual([]);
    expect(r.memory.recent.length).toBeLessThanOrEqual(MEMORY_SIZE);
  });

  it('shows a varied and fitting set of paintings over a whole life', () => {
    let state = startGame({ ...rollLife(21), pace: 'life' });
    let memory: BackdropMemory | null = null;
    const seen = new Set<string>();
    for (let step = 0; step < 2500 && state.phase !== 'ending' && state.phase !== 'dead'; step += 1) {
      if (state.phase === 'outcome') { state = continueGame(state); continue; }
      const c = backdropContext(state, getEvent(state.currentEventId).categories[0]);
      const r = rememberBackdrop(memory, c);
      expect(fit(r.backdrop, c), `${c.event} ${r.backdrop.id}`).not.toBeNull();
      seen.add(r.backdrop.id);
      memory = r.memory;
      state = choose(state, autoChoice(state) ?? firstSafeChoice(state));
    }
    expect(seen.size).toBeGreaterThan(30);
  });
});
