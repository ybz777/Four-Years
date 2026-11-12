import type { GameEvent } from '../src/game/events/types';
import { DERIVED, FLAG_KEYS, requirementPaths } from '../src/game/prereq';
import type { GameState } from '../src/game/types';

/** Every dotted path present in a real game state (objects are walked; arrays are leaves). */
export function statePaths(state: GameState): Set<string> {
  const paths = new Set<string>();
  const walk = (node: unknown, prefix: string) => {
    if (prefix) paths.add(prefix);
    if (node === null || typeof node !== 'object' || Array.isArray(node)) return;
    for (const [key, value] of Object.entries(node)) walk(value, prefix ? `${prefix}.${key}` : key);
  };
  walk(state, '');
  for (const path of [...paths]) {
    const value = path.split('.').reduce<unknown>((node, key) => (node as Record<string, unknown>)?.[key], state);
    if (Array.isArray(value)) paths.add(`${path}.length`);
  }
  return paths;
}

/** Returns one error per prerequisite path that does not exist. Empty means valid. */
export function validatePrerequisites(events: readonly GameEvent[], state: GameState): string[] {
  const valid = statePaths(state);
  const flags = new Set<string>(FLAG_KEYS);
  const errors: string[] = [];
  for (const event of events) {
    for (const path of requirementPaths(event.requires)) {
      if (path.startsWith('flags.')) {
        if (!flags.has(path.slice('flags.'.length))) errors.push(`${event.id}: unregistered flag "${path}"`);
      } else if (path.startsWith('derived.')) {
        if (!(path.slice('derived.'.length) in DERIVED)) errors.push(`${event.id}: unknown derived value "${path}"`);
      } else if (!valid.has(path)) {
        errors.push(`${event.id}: unknown state field "${path}"`);
      }
    }
  }
  return errors;
}

/**
 * Wraps a state so that reading any field that does not exist throws. Absent flags are allowed
 * only if registered in FLAG_KEYS. Used to check the existing events' `when` functions.
 */
export function strictState(state: GameState): GameState {
  const flags = new Set<string>(FLAG_KEYS);
  const wrap = (target: object, path: string): object =>
    new Proxy(target, {
      get(obj, prop, receiver) {
        if (typeof prop === 'symbol') return Reflect.get(obj, prop, receiver);
        if (!(prop in obj)) {
          if (path === 'flags' && flags.has(prop)) return undefined;
          throw new Error(`read of unknown field "${path ? `${path}.` : ''}${prop}"`);
        }
        const value = Reflect.get(obj, prop, receiver);
        return value !== null && typeof value === 'object' ? wrap(value, path ? `${path}.${prop}` : prop) : value;
      },
    });
  return wrap(state, '') as GameState;
}
