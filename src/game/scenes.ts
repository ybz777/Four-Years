import { seasonFor } from './locations';
import type { Category, Focus, GameState, LocationId, Season, Weather } from './types';

/**
 * One painted background. To add a painting, drop it in `public/art/places/` and add an entry
 * here; the selector picks it whenever its tags fit the scene.
 */
export interface Backdrop {
  id: string;
  src: string;
  location: LocationId;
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
  /** The painting already shows this time of day, so no tint is applied. */
  night?: boolean;
  outdoor?: boolean;
}

const place = (location: LocationId, extra: Partial<Backdrop> = {}): Backdrop => ({ id: location, src: `/art/places/${location}.jpg`, location, ...extra });

/**
 * Extra paintings are registered only when the file exists. Missing files stay out of the
 * selector, so a career scene never falls through to an unrelated dorm painting.
 */
export const PLANNED_BACKDROPS: Backdrop[] = [
  { id: 'lecture-hall', src: '/art/places/lecture-hall.jpg', location: 'lecture', focuses: ['midterm', 'finals'] },
  { id: 'lecture-small', src: '/art/places/lecture-small.jpg', location: 'lecture' },
  { id: 'lecture-seminar', src: '/art/places/lecture-seminar.jpg', location: 'lecture', categories: ['academic'] },
  { id: 'lecture-cs', src: '/art/places/lecture-cs.jpg', location: 'lecture' },
  { id: 'lecture-lab', src: '/art/places/lecture-lab.jpg', location: 'lecture' },
  { id: 'lecture-business', src: '/art/places/lecture-business.jpg', location: 'lecture', categories: ['career'] },
  { id: 'lecture-studio', src: '/art/places/lecture-studio.jpg', location: 'lecture' },
  { id: 'lecture-empty', src: '/art/places/lecture-empty.jpg', location: 'lecture' },
  { id: 'lecture-evening', src: '/art/places/lecture-evening.jpg', location: 'lecture', time: ['night'], night: true },
  { id: 'lecture-exam', src: '/art/places/lecture-exam.jpg', location: 'lecture', events: ['daily-exam'], focuses: ['midterm', 'finals'] },
  { id: 'dorm-shared', src: '/art/places/dorm-shared.jpg', location: 'dorm' },
  { id: 'dorm-single', src: '/art/places/dorm-single.jpg', location: 'dorm' },
  { id: 'dorm-messy', src: '/art/places/dorm-messy.jpg', location: 'dorm' },
  { id: 'dorm-clean', src: '/art/places/dorm-clean.jpg', location: 'dorm' },
  { id: 'apartment-living', src: '/art/places/apartment-living.jpg', location: 'apartment' },
  { id: 'apartment-bedroom', src: '/art/places/apartment-bedroom.jpg', location: 'apartment' },
  { id: 'apartment-kitchen', src: '/art/places/apartment-kitchen.jpg', location: 'apartment' },
  { id: 'dorm-desk-night', src: '/art/places/dorm-desk-night.jpg', location: 'dorm', time: ['night'], night: true },
  { id: 'apartment-offcampus', src: '/art/places/apartment-offcampus.jpg', location: 'apartment' },
  { id: 'dorm-hallway', src: '/art/places/dorm-hallway.jpg', location: 'dorm' },
  { id: 'quad-autumn', src: '/art/places/quad-autumn.jpg', location: 'quad', seasons: ['fall'], outdoor: true },
  { id: 'quad-spring', src: '/art/places/quad-spring.jpg', location: 'quad', seasons: ['spring'], outdoor: true },
  { id: 'quad-summer', src: '/art/places/quad-summer.jpg', location: 'quad', seasons: ['summer'], outdoor: true },
  { id: 'quad-winter', src: '/art/places/quad-winter.jpg', location: 'quad', seasons: ['winter'], outdoor: true },
  { id: 'quad-rain', src: '/art/places/quad-rain.jpg', location: 'quad', weather: ['rain'], outdoor: true },
  { id: 'quad-sunset', src: '/art/places/quad-sunset.jpg', location: 'quad', weather: ['golden'], outdoor: true },
  { id: 'campus-walkway', src: '/art/places/campus-walkway.jpg', location: 'street', outdoor: true },
  { id: 'campus-union', src: '/art/places/campus-union.jpg', location: 'quad', outdoor: true },
  { id: 'campus-fountain', src: '/art/places/campus-fountain.jpg', location: 'quad', outdoor: true },
  { id: 'campus-lawn', src: '/art/places/campus-lawn.jpg', location: 'quad', outdoor: true },
  { id: 'campus-courtyard', src: '/art/places/campus-courtyard.jpg', location: 'quad', outdoor: true },
  { id: 'campus-entrance', src: '/art/places/campus-entrance.jpg', location: 'quad', outdoor: true },
  { id: 'library-reading', src: '/art/places/library-reading.jpg', location: 'library' },
  { id: 'library-group', src: '/art/places/library-group.jpg', location: 'library' },
  { id: 'library-computers', src: '/art/places/library-computers.jpg', location: 'library' },
  { id: 'library-night', src: '/art/places/library-night.jpg', location: 'library', time: ['night'], night: true },
  { id: 'library-hall', src: '/art/places/library-hall.jpg', location: 'library' },
  { id: 'library-exterior', src: '/art/places/library-exterior.jpg', location: 'library', outdoor: true },
  { id: 'library-lounge', src: '/art/places/library-lounge.jpg', location: 'library' },
  { id: 'party-dorm', src: '/art/places/party-dorm.jpg', location: 'party', night: true },
  { id: 'party-pub', src: '/art/places/party-pub.jpg', location: 'party', night: true },
  { id: 'social-club', src: '/art/places/social-club.jpg', location: 'party' },
  { id: 'social-gamenight', src: '/art/places/social-gamenight.jpg', location: 'apartment' },
  { id: 'social-org', src: '/art/places/social-org.jpg', location: 'quad', outdoor: true },
  { id: 'social-outdoor', src: '/art/places/social-outdoor.jpg', location: 'quad', outdoor: true, categories: ['social'] },
  { id: 'career-interview', src: '/art/places/career-interview.jpg', location: 'career', categories: ['career', 'work'] },
  { id: 'career-lobby', src: '/art/places/career-lobby.jpg', location: 'office' },
  { id: 'career-intern', src: '/art/places/career-intern.jpg', location: 'office', categories: ['work'] },
  { id: 'career-center', src: '/art/places/career-center.jpg', location: 'career' },
  { id: 'career-network', src: '/art/places/career-network.jpg', location: 'career', categories: ['career'] },
  { id: 'romance-walk', src: '/art/places/romance-walk.jpg', location: 'street', categories: ['dating'], night: true },
  { id: 'romance-bench', src: '/art/places/romance-bench.jpg', location: 'quad', categories: ['dating'], outdoor: true },
  { id: 'romance-roof', src: '/art/places/romance-roof.jpg', location: 'street', categories: ['dating'], night: true },
  { id: 'romance-cafe', src: '/art/places/romance-cafe.jpg', location: 'cafe', categories: ['dating'] },
  { id: 'romance-cinema', src: '/art/places/romance-cinema.jpg', location: 'street', categories: ['dating'] },
  { id: 'romance-river', src: '/art/places/romance-river.jpg', location: 'street', categories: ['dating'], outdoor: true },
  { id: 'event-orientation', src: '/art/places/event-orientation.jpg', location: 'quad', focuses: ['arrival'], outdoor: true },
  { id: 'event-results', src: '/art/places/event-results.jpg', location: 'lecture', focuses: ['finals'] },
  { id: 'graduation-hall', src: '/art/places/graduation-hall.jpg', location: 'graduation', moments: ['ceremony', 'diploma'] },
  { id: 'event-holiday', src: '/art/places/event-holiday.jpg', location: 'apartment', seasons: ['winter'] },
  { id: 'event-springfest', src: '/art/places/event-springfest.jpg', location: 'quad', seasons: ['spring'], outdoor: true },
];

export const BACKDROPS: Backdrop[] = [
  place('quad', { outdoor: true }),
  place('dorm'),
  place('library'),
  place('lecture'),
  place('dining'),
  place('store'),
  place('apartment'),
  place('career'),
  place('party', { night: true }),
  place('street', { outdoor: true, night: true }),
  place('cafe'),
  place('graduation', { outdoor: true, moments: ['ceremony', 'diploma'] }),
  place('clinic'),
  place('office'),
  place('bus', { outdoor: true }),
];

export interface BackdropContext {
  location: LocationId;
  season: Season;
  weather: Weather;
  category?: Category;
  focus?: Focus;
  event?: string;
  moment?: string;
  /** Stable number for this scene, so the same scene always gets the same painting. */
  seed: number;
}

/** How well a painting fits; null when a tag rules it out. */
export function fit(b: Backdrop, c: BackdropContext): number | null {
  if (b.location !== c.location) return null;
  let score = 1;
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
  return h;
}

function recentIds(previous?: string | readonly string[]): string[] {
  if (!previous) return [];
  return typeof previous === 'string' ? [previous] : [...previous];
}

/** The best-fitting painting for a scene, avoiding recent paintings when another fit exists. */
export function pickBackdrop(c: BackdropContext, previous?: string | readonly string[], registry: Backdrop[] = BACKDROPS): Backdrop {
  const recent = recentIds(previous);
  const last = recent[recent.length - 1];
  const scored = registry.flatMap((b) => {
    const s = fit(b, c);
    return s === null ? [] : [{ b, s }];
  });
  if (!scored.length) return registry.find((b) => b.location === c.location) ?? place(c.location);
  const top = Math.max(...scored.map((x) => x.s));
  let pool = scored.filter((x) => x.s >= top - 1).map((x) => x.b);
  // Important tagged scenes keep their painting even if it was shown recently.
  if (top < 6) {
    const unused = pool.filter((b) => !recent.includes(b.id));
    if (unused.length) pool = unused;
    else {
      const notLast = pool.filter((b) => b.id !== last);
      if (notLast.length) pool = notLast;
      else {
        const others = scored.map((x) => x.b).filter((b) => b.id !== last);
        if (others.length) pool = others;
      }
    }
  }
  return pool[hash(c.seed, `${c.location}:${c.event ?? ''}:${c.season}`) % pool.length]!;
}

export function backdropContext(state: GameState, category?: Category): BackdropContext {
  return {
    location: state.sceneLocation,
    season: seasonFor(state.time.term, state.time.week),
    weather: state.sceneWeather,
    category,
    focus: state.time.focus,
    event: state.currentEventId,
    seed: state.seed + state.beatIndex * 31 + ((state.daily?.played ?? 0) - (state.daily?.scene && state.phase === 'outcome' ? 1 : 0)) * 7,
  };
}
