import { seasonFor } from './locations';
import type { Category, Focus, GameState, LocationId, MajorId, Season, Weather } from './types';

export type BackdropGroup = 'original' | 'classroom' | 'housing' | 'campus' | 'library' | 'social' | 'career' | 'romance' | 'special';

/**
 * One painted background. To add a painting, drop it in `public/art/places/` and add an entry
 * here; the selector picks it whenever its tags fit the scene.
 */
export interface Backdrop {
  id: string;
  src: string;
  location: LocationId;
  /** Art inventory group. Metadata only. */
  group?: BackdropGroup;
  seasons?: Season[];
  weather?: Weather[];
  /** Day or night. Untagged paintings can appear at either time. */
  time?: Array<'day' | 'night'>;
  categories?: Category[];
  focuses?: Focus[];
  /** Specific event ids this painting was made for. */
  events?: string[];
  /** Named moments outside events, such as the graduation sequence. */
  moments?: string[];
  /** Boundaries that rule a painting out without making it a specialist. */
  within?: { seasons?: Season[]; weather?: Weather[]; majors?: MajorId[] };
  /**
   * Scene cues this painting illustrates: an event id, `event#variant`, or a tag from
   * `sceneCues`. A match ranks the painting above general ones.
   */
  cues?: string[];
  /** Cues that claim the painting outright, the way `events` does. */
  fixed?: string[];
  /** Shown only when one of its `cues` or `fixed` cues is present. */
  only?: boolean;
  /** Cues that make the painting likelier among equally fitting ones. */
  favors?: string[];
  /** Relative share among equally fitting paintings. */
  weight?: number;
  /** Other locations whose events are staged there but depict this place; cues only. */
  hosts?: LocationId[];
  /** The painting already shows this time of day, so no tint is applied. */
  night?: boolean;
  outdoor?: boolean;
}

type Extra = Partial<Backdrop>;
const place = (location: LocationId, extra: Extra = {}): Backdrop => ({ id: location, src: `/art/places/${location}.jpg`, location, group: 'original', ...extra });

const DRY: Weather[] = ['clear', 'golden', 'overcast'];
const LEAFY: Season[] = ['fall', 'spring', 'summer'];

/** The fifteen paintings the game began with. */
export const ORIGINAL_BACKDROPS: Backdrop[] = [
  place('quad', { outdoor: true, favors: ['fall'] }),
  place('dorm', { fixed: ['intimacy'] }),
  place('library'),
  place('lecture', { favors: ['lecture-nod'] }),
  place('dining'),
  place('store'),
  place('apartment', { favors: ['quiet-love'] }),
  place('career', { fixed: ['fair'] }),
  place('party', { night: true, cues: ['party'] }),
  place('street', { outdoor: true, night: true, fixed: ['conflict'] }),
  place('cafe', { favors: ['ai-market', 'linkedin'] }),
  place('graduation', { outdoor: true, moments: ['ceremony', 'diploma'] }),
  place('clinic'),
  place('office'),
  place('bus', { outdoor: true }),
];

const maker = (group: BackdropGroup, base: Extra = {}) =>
  (id: string, location: LocationId, extra: Extra = {}): Backdrop => ({ id, src: `/art/places/${id}.jpg`, location, group, ...base, ...extra });
const classroom = maker('classroom');
const housing = maker('housing');
const campus = maker('campus', { outdoor: true, within: { seasons: LEAFY, weather: DRY } });
const library = maker('library');
const social = maker('social');
const career = maker('career', { only: true });
const romance = maker('romance', { only: true, night: true });
const special = maker('special', { only: true });

/** Paintings added by the background expansion. */
export const EXPANSION_BACKDROPS: Backdrop[] = [
  classroom('lecture-hall', 'lecture', { favors: ['lecture-nod', 'meet-someone', 'daily-meet'] }),
  classroom('lecture-small', 'lecture', { favors: ['daily-missed-quiz'] }),
  classroom('lecture-seminar', 'lecture', { favors: ['major:history', 'major:political-science', 'major:communications', 'notes-ask'] }),
  classroom('lecture-cs', 'lecture', { within: { majors: ['cs', 'engineering', 'undeclared'] }, favors: ['major:cs'], weight: 2.5 }),
  classroom('lecture-lab', 'lecture', { within: { majors: ['biology', 'engineering', 'psychology', 'undeclared'] }, favors: ['major:biology', 'major:engineering'], weight: 2 }),
  classroom('lecture-business', 'lecture', { within: { majors: ['business', 'economics', 'communications', 'undeclared'] }, favors: ['major:business', 'major:economics'], weight: 2.5 }),
  classroom('lecture-studio', 'lecture', { within: { majors: ['art'] }, favors: ['major:art'], weight: 2 }),
  classroom('lecture-empty', 'lecture', { cues: ['daily-romance-notice', 'daily-opportunity'], hosts: ['office'], favors: ['golden'] }),
  classroom('lecture-evening', 'lecture', { cues: ['evening'], only: true, night: true }),
  classroom('lecture-exam', 'lecture', { fixed: ['daily-tired-exam', 'dropped-exam'], cues: ['exam-class'], only: true }),

  housing('dorm-shared', 'dorm', { fixed: ['move-in'], favors: ['leftovers'] }),
  housing('dorm-single', 'dorm', { favors: ['daily-sick', 'flu', 'daily-late'] }),
  housing('dorm-messy', 'dorm', { cues: ['daily-burnout', 'daily-recover'], favors: ['exam-season'] }),
  housing('dorm-clean', 'dorm', { favors: ['daily-family', 'week-planner'] }),
  housing('apartment-living', 'apartment', { favors: ['daily-text', 'daily-invite', 'daily-family'] }),
  housing('apartment-bedroom', 'apartment', { cues: ['apartment-august', 'intimacy'], favors: ['daily-sick', 'daily-recover'] }),
  housing('apartment-kitchen', 'apartment', { cues: ['leftovers', 'daily-meet'], weight: 0.7 }),
  housing('dorm-desk-night', 'dorm', { fixed: ['energy-drinks'], cues: ['daily-exhausted', 'evening'], only: true, night: true }),
  housing('apartment-offcampus', 'apartment', { favors: ['daily-party', 'daily-evening'] }),
  housing('dorm-hallway', 'dorm', { fixed: ['daily-meet', 'package-theft'], cues: ['daily-party#0'], only: true }),

  campus('quad-autumn', 'quad', { within: { seasons: ['fall'], weather: DRY }, weight: 5 }),
  campus('quad-spring', 'quad', { within: { seasons: ['spring'], weather: DRY }, weight: 5 }),
  campus('quad-summer', 'quad', { within: { seasons: ['summer'], weather: DRY }, cues: ['summer-fork'], weight: 4 }),
  campus('quad-winter', 'quad', { cues: ['winter', 'snow', 'winter-break'], only: true, hosts: ['street'], within: { weather: ['clear', 'overcast', 'snow', 'golden', 'night'] } }),
  campus('quad-rain', 'quad', { cues: ['rain'], only: true, within: {} }),
  campus('quad-sunset', 'quad', { fixed: ['quad-light'], cues: ['sunset'], only: true }),
  campus('campus-walkway', 'quad', { favors: ['daily-drift', 'ordinary-week'] }),
  campus('campus-union', 'quad', { favors: ['daily-meet#mutual', 'daily-favor', 'almost-offer'] }),
  campus('campus-fountain', 'quad', { favors: ['daily-meet#campus'] }),
  campus('campus-lawn', 'quad', { favors: ['daily-hangout#3'] }),
  campus('campus-courtyard', 'quad', { favors: ['morning'] }),
  campus('campus-entrance', 'quad', { favors: ['early-term'] }),

  library('library-main', 'library', { favors: ['vague-spec', 'daily-exam#0'] }),
  library('library-reading', 'library', { fixed: ['rain-friend'], favors: ['daily-assignment#3'] }),
  library('library-group', 'library', { fixed: ['group-project'], favors: ['daily-exam#1'] }),
  library('library-computers', 'library', { cues: ['entry-level', 'daily-assignment#1'], favors: ['printing', 'daily-project'], weight: 0.5 }),
  library('library-night', 'library', { fixed: ['finals-night', 'leetcode', 'senior-grind'], cues: ['evening'], only: true, night: true }),
  library('library-hall', 'library', { cues: ['midterm-wall'], favors: ['exam-season', 'daily-exam#2'] }),
  library('library-exterior', 'library', { outdoor: true, cues: ['ordinary-week', 'daily-assignment#0'], within: { seasons: LEAFY, weather: DRY }, weight: 0.5 }),
  library('library-lounge', 'library', { favors: ['daily-assignment#2', 'daily-exam#1'] }),

  social('party-house', 'party', { night: true, cues: ['party', 'daily-party-night#1'], fixed: ['daily-meet#party'], hosts: ['quad'] }),
  social('party-dorm', 'party', { night: true, cues: ['dorm-party'], favors: ['under-21'], fixed: ['daily-meet#party'], hosts: ['quad'] }),
  social('party-pub', 'cafe', { night: true, cues: ['pub'], only: true, hosts: ['party'] }),
  social('social-club', 'lecture', { fixed: ['daily-club-meeting', 'daily-club-lead'], cues: ['club-inside'], only: true, hosts: ['quad'] }),
  social('social-cafe', 'cafe', { favors: ['daily-new-friend', 'referral', 'daily-job'] }),
  social('social-gamenight', 'party', { night: true, fixed: ['daily-party-night#2'], cues: ['games'], only: true, hosts: ['dorm', 'apartment'] }),
  social('social-org', 'quad', { outdoor: true, fixed: ['club-fair', 'daily-meet#club'], cues: ['club-outside'], only: true }),
  social('social-outdoor', 'quad', { outdoor: true, cues: ['daily-hangout#3', 'daily-new-friend'], only: true, within: { seasons: LEAFY, weather: DRY } }),

  career('career-fair', 'career', { fixed: ['fair'] }),
  career('career-interview', 'office', { fixed: ['daily-career-interview', 'daily-job-interview'], hosts: ['store'] }),
  career('career-lobby', 'career', { cues: ['lobby'] }),
  career('career-intern', 'office', { fixed: ['unpaid', 'internship-offer'], cues: ['daily-career#0'], hosts: ['career'] }),
  career('career-center', 'office', { fixed: ['career-center', 'daily-job#3'], cues: ['daily-career#2', 'daily-opportunity'], hosts: ['career'] }),
  career('career-network', 'career', { fixed: ['future-leaders'] }),

  romance('romance-walk', 'street', { outdoor: true, fixed: ['date:walk'], hosts: ['cafe'] }),
  romance('romance-bench', 'street', { outdoor: true, fixed: ['date:bench'], hosts: ['cafe'] }),
  romance('romance-roof', 'street', { outdoor: true, fixed: ['date:roof'], hosts: ['cafe'] }),
  romance('romance-cafe', 'cafe', { fixed: ['awkward-date', 'daily-romance-date'] }),
  romance('romance-cinema', 'street', { fixed: ['date:cinema'], hosts: ['cafe'] }),
  romance('romance-river', 'street', { outdoor: true, fixed: ['date:river'], hosts: ['cafe'] }),

  special('event-orientation', 'quad', { outdoor: true, cues: ['orientation'], within: { weather: DRY } }),
  special('event-results', 'library', { fixed: ['results'], hosts: ['lecture'] }),
  special('graduation-ceremony', 'graduation', { outdoor: true, fixed: ['ceremony'] }),
  special('graduation-hall', 'graduation', { fixed: ['graduation-hall'] }),
  special('event-holiday', 'dorm', { cues: ['holiday'], hosts: ['apartment', 'street', 'dining'] }),
  special('event-springfest', 'quad', { outdoor: true, fixed: ['festival'], within: { seasons: ['spring'], weather: DRY } }),
];

/** Paintings still to be made. They stay out of the selector until their files exist. */
export const PLANNED_BACKDROPS: Backdrop[] = [];

export const BACKDROPS: Backdrop[] = [...ORIGINAL_BACKDROPS, ...EXPANSION_BACKDROPS];

export interface BackdropContext {
  location: LocationId;
  season: Season;
  weather: Weather;
  category?: Category;
  focus?: Focus;
  event?: string;
  moment?: string;
  major?: MajorId;
  /** What this scene depicts beyond its location; see `sceneCues`. */
  cues?: string[];
  /** Stable number for this scene, so the same scene always gets the same painting. */
  seed: number;
  /** The life this scene belongs to. Only scenes of a life take part in its history. */
  run?: number;
}

const has = (wanted: string[] | undefined, c: BackdropContext): boolean =>
  Boolean(wanted && c.cues && wanted.some((cue) => c.cues!.includes(cue)));

/** Whether a painting belongs at this scene's location. */
export function servesLocation(b: Backdrop, c: BackdropContext): boolean {
  if (b.location === c.location) return true;
  return Boolean(b.hosts?.includes(c.location)) && (has(b.cues, c) || has(b.fixed, c));
}

/** How well a painting fits; null when a tag rules it out. */
export function fit(b: Backdrop, c: BackdropContext): number | null {
  if (!servesLocation(b, c)) return null;
  let score = 1;
  if (b.within) {
    if (b.within.seasons && !b.within.seasons.includes(c.season)) return null;
    if (b.within.weather && !b.within.weather.includes(c.weather)) return null;
    if (b.within.majors && (!c.major || !b.within.majors.includes(c.major))) return null;
  }
  if (has(b.fixed, c)) score += 6;
  else if (has(b.cues, c)) score += 3;
  else if (b.only) return null;
  if (b.seasons) {
    if (!b.seasons.includes(c.season)) return null;
    score += 2;
  }
  if (b.weather) {
    if (!b.weather.includes(c.weather)) return null;
    score += 2;
  }
  if (b.time) {
    const now = c.weather === 'night' ? 'night' : 'day';
    if (!b.time.includes(now)) return null;
    score += 2;
  }
  if (b.categories) {
    if (!c.category || !b.categories.includes(c.category)) return null;
    score += 2;
  }
  if (b.focuses) {
    if (!c.focus || !b.focuses.includes(c.focus)) return null;
    score += 2;
  }
  if (b.events) {
    if (!c.event || !b.events.includes(c.event)) return null;
    score += 6;
  }
  if (b.moments && c.moment) {
    if (!b.moments.includes(c.moment)) return null;
    score += 6;
  }
  return score;
}

function hash(n: number, s: string): number {
  let h = (n ^ 0x811c9dc5) >>> 0;
  for (let i = 0; i < s.length; i += 1) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193) >>> 0;
  // Avalanche, so that neighboring seeds land far apart in the pool.
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b) >>> 0;
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35) >>> 0;
  return (h ^ (h >>> 16)) >>> 0;
}

function recentIds(previous?: string | readonly string[]): string[] {
  if (!previous) return [];
  return typeof previous === 'string' ? [previous] : [...previous];
}

/** How many of a pool's paintings rest after being shown. */
export function cooldown(size: number): number {
  if (size <= 1) return 0;
  return size <= 4 ? size - 1 : Math.min(6, Math.ceil(size * 0.6));
}

/** Ids from `pool` in the order last shown, newest last. Scenes elsewhere are skipped. */
function shownFrom(pool: Backdrop[], recent: readonly string[]): string[] {
  const ids = new Set(pool.map((b) => b.id));
  const out: string[] = [];
  for (let i = recent.length - 1; i >= 0; i -= 1) {
    const id = recent[i]!;
    if (ids.has(id) && !out.includes(id)) out.unshift(id);
  }
  return out;
}

function rested(pool: Backdrop[], recent: readonly string[]): Backdrop[] {
  const size = cooldown(pool.length);
  if (!size) return pool;
  const tired = shownFrom(pool, recent).slice(-size);
  return pool.filter((b) => !tired.includes(b.id));
}

function draw(pool: Backdrop[], c: BackdropContext): Backdrop {
  if (pool.length === 1) return pool[0]!;
  const weights = pool.map((b) => (b.weight ?? 1) * (has(b.favors, c) ? 3 : 1));
  const key = `${c.location}:${c.event ?? ''}:${c.season}`;
  let roll = (hash(c.seed, key) / 2 ** 32) * weights.reduce((sum, w) => sum + w, 0);
  for (let i = 0; i < pool.length; i += 1) {
    roll -= weights[i]!;
    if (roll < 0) return pool[i]!;
  }
  return pool[pool.length - 1]!;
}

/** The best-fitting painting for a scene, avoiding recent paintings when another fit exists. */
export function pickBackdrop(c: BackdropContext, previous?: string | readonly string[], registry: Backdrop[] = BACKDROPS): Backdrop {
  const recent = recentIds(previous);
  const scored = registry.flatMap((b) => {
    const s = fit(b, c);
    return s === null ? [] : [{ b, s }];
  });
  if (!scored.length) return registry.find((b) => b.location === c.location && !b.only) ?? place(c.location);
  const top = Math.max(...scored.map((x) => x.s));
  const best = scored.filter((x) => x.s >= top - 1).map((x) => x.b);
  // Meeting someone at a party carries on at the party already shown.
  const ongoing = has(['daily-meet#party'], c) ? best.find((b) => b.id === recent[recent.length - 1]) : undefined;
  if (ongoing) return ongoing;
  // Important tagged scenes keep to their own paintings.
  if (top >= 6) return draw(rested(best, recent), c);

  const all = scored.map((x) => x.b);
  const others = all.filter((b) => !best.includes(b));
  if (others.length && best.length <= 2) {
    // One or two specialists give way now and then, instead of cycling among themselves.
    const ids = new Set(all.map((b) => b.id));
    const here = recent.filter((id) => ids.has(id));
    const isBest = (id: string) => best.some((b) => b.id === id);
    const last = here[here.length - 1];
    const before = here[here.length - 2];
    const yieldNow = best.length === 1
      ? here.slice(-(others.length > 1 ? 2 : 1)).some(isBest)
      : last !== undefined && before !== undefined && isBest(last) && isBest(before);
    if (yieldNow) return draw(rested(others, recent), c);
  }
  return draw(rested(best, recent), c);
}

const EVENING_EVENTS = new Set(['daily-evening', 'daily-party', 'energy-drinks', 'finals-night', 'daily-exhausted']);
/** Untimed indoor scenes that sometimes fall in the evening. */
const LOOSE_EVENTS = new Set(['week-planner', 'lecture-nod', 'notes-ask', 'daily-exam', 'daily-assignment', 'vague-spec', 'interpretive-dance', 'daily-text', 'daily-career-lead', 'laptop-dies']);
const FESTIVE_EVENTS = new Set(['daily-break', 'daily-family', 'daily-evening', 'daily-invite', 'daily-hangout', 'week-planner']);
const STROLL_EVENTS = new Set(['ordinary-week', 'daily-meet', 'daily-new-friend', 'daily-drift', 'fallback-week']);

/** Dating scenes whose text names no place, and the settings that suit each. */
const DATE_SCENES = ['daily-romance-ask', 'daily-romance-after'];
const DATE_SPOTS = ['cinema', 'walk', 'roof', 'river', 'bench'];
/** Harder conversations happen outdoors. */
const STROLL_SCENES = ['daily-romance-friction', 'daily-romance-part', 'reconciliation', 'breakup'];
const STROLL_SPOTS = ['bench', 'walk', 'river'];

function playedBefore(state: GameState): number {
  return (state.daily?.played ?? 0) - (state.daily?.scene && state.phase === 'outcome' ? 1 : 0);
}

function turnIndex(state: GameState): number {
  const lived = state.phase === 'outcome' ? state.daily?.scene?.lived : undefined;
  return lived ?? state.week?.index ?? 0;
}

function sceneSeed(state: GameState): number {
  return state.seed + state.beatIndex * 31 + playedBefore(state) * 7 + (state.phase === 'week' ? turnIndex(state) * 13 : 0);
}

/** What the current scene depicts. Reads saved state only and never draws from the game's dice. */
export function sceneCues(state: GameState): string[] {
  const event = state.currentEventId ?? '';
  const { year, term, week, focus, age } = state.time;
  const season = seasonFor(term, week);
  const weather = state.sceneWeather;
  const scene = event.startsWith('daily-') ? state.daily?.scene : null;
  const npc = scene?.npc ? state.world?.npcs?.[scene.npc] : undefined;
  const adult = age >= 21;
  const cues: string[] = [event, season, weather, `major:${state.character?.majorId}`, adult ? 'adult' : 'under-21'];
  if (scene) cues.push(`${event}#${event === 'daily-meet' ? npc?.metAt ?? 'campus' : scene.variant}`);
  const roll = hash(sceneSeed(state), `${event}:cue`) % 100;

  if (weather === 'night' || EVENING_EVENTS.has(event) || (LOOSE_EVENTS.has(event) && roll < (state.sceneLocation === 'lecture' ? 20 : 8))) cues.push('evening');
  if (weather === 'golden' && roll < 45) cues.push('sunset');
  if (focus === 'midterm' || focus === 'finals') {
    cues.push('exam-season');
    if ((event === 'lecture-nod' || event === 'notes-ask') && roll >= 80) cues.push('exam-class');
  }
  if (event === 'daily-poor-grade' || (event === 'daily-grades' && roll < 75)) cues.push('results');

  const turns = turnIndex(state);
  if (term === 'fall' && week <= 6 && turns < 3) {
    cues.push('early-term');
    if (year === 1 && (STROLL_EVENTS.has(event) || event === 'daily-club') && npc?.metAt !== 'party') cues.push('orientation');
  }
  const festive = term === 'fall' ? focus === 'finals' && FESTIVE_EVENTS.has(event) && roll >= 40 : term === 'spring' && event === 'daily-break' && roll >= 50;
  if (festive) cues.push('holiday');
  else if (event === 'daily-break' && season === 'winter') cues.push('winter-break');
  if (season === 'spring' && npc?.metAt !== 'party' && (event === 'daily-club' || (STROLL_EVENTS.has(event) && roll >= 85))) cues.push('festival');

  if (event === 'daily-club') cues.push(!DRY.includes(weather) || season === 'winter' ? 'club-inside' : 'club-outside');
  if (event === 'daily-party-night' && (scene?.variant === 0 || scene?.variant === 3)) cues.push('dorm-party');
  if (event === 'career-fair' || event === 'daily-career-fair') cues.push('fair');
  if (event === 'daily-career' && (scene?.variant === 1 || roll < 25)) cues.push('lobby');
  if (adult && roll < 70 && ((event === 'daily-hangout' && (scene?.variant === 0 || scene?.variant === 2)) || event === 'daily-party-night')) cues.push('pub');
  if (event === 'daily-invite' && roll >= 75) cues.push('games');
  const date = DATE_SCENES.indexOf(event);
  const offset = hash(state.seed, 'date') % DATE_SPOTS.length;
  if (date >= 0) cues.push(`date:${DATE_SPOTS[(offset + date + year) % DATE_SPOTS.length]}`);
  const stroll = STROLL_SCENES.indexOf(event);
  if (stroll >= 0) cues.push(`date:${STROLL_SPOTS[(offset + stroll + year) % STROLL_SPOTS.length]}`);
  return cues;
}

export function backdropContext(state: GameState, category?: Category): BackdropContext {
  return {
    location: state.sceneLocation,
    season: seasonFor(state.time.term, state.time.week),
    weather: state.sceneWeather,
    category,
    focus: state.time.focus,
    event: state.currentEventId,
    major: state.character?.majorId,
    cues: sceneCues(state),
    seed: sceneSeed(state),
    run: state.seed,
  };
}

/** The ending's graduation sequence: one step in the commencement hall, one on the lawn. */
export function graduationContext(step: 'ceremony' | 'diploma', run: number): BackdropContext {
  const indoors = step === 'ceremony' ? run % 2 === 0 : run % 2 !== 0;
  return {
    location: 'graduation', season: 'spring', weather: 'golden', seed: run,
    ...(indoors ? { cues: ['graduation-hall'] } : { moment: step }),
  };
}

/** The paintings shown lately in one life, oldest first. */
export interface BackdropMemory {
  run: number;
  key: string;
  current: string;
  recent: string[];
}

export const MEMORY_SIZE = 24;

export const sceneKey = (c: BackdropContext): string => `${c.location}:${c.seed}:${c.event ?? ''}:${c.moment ?? ''}`;

/** Keeps one painting for the whole of a scene and carries the history to the next. */
export function rememberBackdrop(memory: BackdropMemory | null, c: BackdropContext, registry: Backdrop[] = BACKDROPS): { memory: BackdropMemory; backdrop: Backdrop } {
  const run = c.run ?? 0;
  const key = sceneKey(c);
  const mine = memory?.run === run ? memory : null;
  let recent = mine?.recent ?? [];
  if (mine?.key === key) {
    const held = registry.find((b) => b.id === mine.current);
    if (held && (held.location === c.location || held.hosts?.includes(c.location))) return { memory: mine, backdrop: held };
  } else if (mine) {
    recent = [...recent, mine.current].slice(-MEMORY_SIZE);
  }
  const backdrop = pickBackdrop(c, recent, registry);
  return { memory: { run, key, current: backdrop.id, recent: [...recent] }, backdrop };
}

function toMemory(value: unknown): BackdropMemory | null {
  const m = value as Partial<BackdropMemory> | null;
  if (!m || typeof m.run !== 'number' || typeof m.key !== 'string' || typeof m.current !== 'string' || !Array.isArray(m.recent)) return null;
  return { run: m.run, key: m.key, current: m.current, recent: m.recent.filter((id) => typeof id === 'string').slice(-MEMORY_SIZE) };
}

export function parseMemory(raw: string | null): BackdropMemory | null {
  if (!raw) return null;
  try {
    return toMemory(JSON.parse(raw));
  } catch {
    return null;
  }
}

/** Histories of the few most recent lives, so that switching save slots keeps each one. */
export const MEMORY_RUNS = 4;

export function parseMemories(raw: string | null): BackdropMemory[] {
  if (!raw) return [];
  try {
    const list: unknown = JSON.parse(raw);
    return (Array.isArray(list) ? list : [list]).flatMap((m) => toMemory(m) ?? []).slice(-MEMORY_RUNS);
  } catch {
    return [];
  }
}

export function storeMemory(list: readonly BackdropMemory[], memory: BackdropMemory): BackdropMemory[] {
  return [...list.filter((m) => m.run !== memory.run), memory].slice(-MEMORY_RUNS);
}
