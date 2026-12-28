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

/** The best-fitting painting for a scene, avoiding the one shown just before when possible. */
export function pickBackdrop(c: BackdropContext, previous?: string, registry: Backdrop[] = BACKDROPS): Backdrop {
  const scored = registry.flatMap((b) => {
    const s = fit(b, c);
    return s === null ? [] : [{ b, s }];
  });
  if (!scored.length) return registry.find((b) => b.location === c.location) ?? place(c.location);
  const top = Math.max(...scored.map((x) => x.s));
  let pool = scored.filter((x) => x.s >= top - 1).map((x) => x.b);
  if (pool.length === 1 && pool[0]!.id === previous && top < 6) {
    const others = scored.map((x) => x.b).filter((b) => b.id !== previous);
    if (others.length) pool = others;
  }
  const fresh = pool.length > 1 ? pool.filter((b) => b.id !== previous) : pool;
  return fresh[hash(c.seed, c.location) % fresh.length]!;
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
