import { CALENDAR, toTime } from '../src/game/calendar';
import { rollLife } from '../src/game/create';
import { candidateEvents, choose, continueGame, currentChoices, startGame } from '../src/game/engine';
import type { Rng } from '../src/game/rng';
import type { GameState, TraitId } from '../src/game/types';
import { en } from '../src/i18n/text';

/** Deep copy with every engine string rendered in English, for comparing against English expectations. */
export function plain<T>(value: T): T {
  if (typeof value === 'string') return en(value) as T;
  if (Array.isArray(value)) return value.map(plain) as T;
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, plain(v)])) as T;
  return value;
}

/** Traits with no core-trait modifiers (and not `bookish`), so scenario numbers stay exact. */
export const NEUTRAL_TRAITS: TraitId[] = ['night-owl', 'blunt', 'optimistic'];

/** Choices that can end the run; test policies never pick them. */
export const FATAL_CHOICES = new Set(['pill', 'drive', 'fight', 'unprotected', 'five', 'toward', 'wait', 'down', 'run']);

/**
 * A real new game (startGame) moved to a calendar beat. `beatIndex` and `time` are always set
 * together from the actual CALENDAR, the queue and recency are cleared, and traits are neutral.
 */
export function stateAt(seed: number, beatIndex: number, edit?: (state: GameState) => void): GameState {
  const state = startGame(rollLife(seed));
  const beat = CALENDAR[beatIndex];
  if (!beat) throw new Error(`no beat ${beatIndex}`);
  state.beatIndex = beatIndex;
  state.time = toTime(beat);
  state.phase = 'play';
  state.outcome = null;
  state.queue = [];
  state.recent = [];
  state.banner = null;
  state.character.traitIds = [...NEUTRAL_TRAITS];
  edit?.(state);
  return state;
}

export const candidateIds = (state: GameState) => candidateEvents(state).map((event) => event.id);

/** A neutral RNG: every roll returns the midpoint (0.5). */
export const neutralRng: Rng = {
  next: () => 0.5,
  int: (min, max) => Math.floor((min + max) / 2),
  chance: (p) => 0.5 < p,
  pick: (items) => items[Math.floor(items.length * 0.5)]!,
  range: (min, max) => (min + max) / 2,
  state: () => 0,
};

/** An RNG stub whose `next()` and `chance()` use a fixed value. */
export function fixedRng(value: number): Rng {
  return { ...neutralRng, next: () => value, chance: (p) => value < p };
}

/** First enabled, non-fatal choice. */
export function firstSafeChoice(state: GameState): string {
  const choices = currentChoices(state).filter((choice) => !choice.disabled?.(state));
  const safe = choices.find((choice) => !FATAL_CHOICES.has(choice.id) && !choice.wild);
  const pick = safe ?? choices.find((choice) => !FATAL_CHOICES.has(choice.id)) ?? choices[0];
  if (!pick) throw new Error(`no choice at ${state.currentEventId}`);
  return pick.id;
}

/** Choose (asserting the engine accepted it), returning the outcome state. */
export function mustChoose(state: GameState, choiceId: string): GameState {
  const next = choose(state, choiceId);
  if (next === state || next.phase !== 'outcome') {
    throw new Error(`choice ${choiceId} rejected at ${state.currentEventId}`);
  }
  return next;
}

/** Play with the first-safe-choice policy until the run ends. Returns the final state. */
export function playToEnd(start: GameState, maxSteps = 250): GameState {
  let state = start;
  for (let step = 0; step < maxSteps; step += 1) {
    if (state.phase === 'ending' || state.phase === 'dead') return state;
    state = state.phase === 'outcome' ? continueGame(state) : mustChoose(state, firstSafeChoice(state));
  }
  throw new Error(`run did not end within ${maxSteps} steps (at ${state.currentEventId})`);
}

/** In-memory localStorage for save tests. */
export class MemoryStorage implements Storage {
  private data = new Map<string, string>();
  get length() {
    return this.data.size;
  }
  clear() {
    this.data.clear();
  }
  getItem(key: string) {
    return this.data.has(key) ? (this.data.get(key) as string) : null;
  }
  key(index: number) {
    return [...this.data.keys()][index] ?? null;
  }
  removeItem(key: string) {
    this.data.delete(key);
  }
  setItem(key: string, value: string) {
    this.data.set(key, String(value));
  }
}
