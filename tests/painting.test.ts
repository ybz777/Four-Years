/** @vitest-environment happy-dom */
import { act, createElement, type ComponentProps } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { Painting } from '../src/components/Painting';
import { graduationContext, parseMemories, type BackdropContext } from '../src/game/scenes';
import { MemoryStorage } from './helpers';

let container: HTMLDivElement;
let root: ReturnType<typeof createRoot>;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  Object.defineProperty(globalThis, 'localStorage', { value: new MemoryStorage(), configurable: true, writable: true });
  container = document.createElement('div');
  root = createRoot(container);
});
afterEach(() => act(() => root.unmount()));

const show = (props: ComponentProps<typeof Painting>) => {
  act(() => root.render(createElement(Painting, props)));
  return container.querySelector<HTMLElement>('.painting-wrap')!.dataset.backdrop!;
};
const base = { season: 'fall', weather: 'clear', year: 1 } as const;

it('keeps the original paintings behind menus and uses graduation art in the ending', () => {
  expect(show({ ...base, location: 'quad', weather: 'golden' })).toBe('quad');
  expect(show({ ...base, location: 'quad' })).toBe('quad');
  expect(show({ ...base, location: 'library', season: 'summer' })).toBe('library');
  expect(show({ ...base, location: 'graduation', scene: 'ceremony', context: graduationContext('ceremony', 2) })).toBe('graduation-hall');
  expect(show({ ...base, location: 'graduation', scene: 'diploma', context: graduationContext('diploma', 2) })).toBe('graduation');
  expect(localStorage.getItem('four-years-backdrop-memory')).toBeNull();
});

it('rotates through scenes, stores the history, and falls back when a file fails', () => {
  const scene = (seed: number): ComponentProps<typeof Painting> => {
    const context: BackdropContext = { location: 'dorm', ...base, seed, run: 77 };
    return { ...base, location: 'dorm', context };
  };
  const seen = [1, 2, 3, 4].map((seed) => show(scene(seed)));
  expect(new Set(seen).size).toBe(4);
  expect(show(scene(4))).toBe(seen[3]);
  expect(parseMemories(localStorage.getItem('four-years-backdrop-memory'))[0]).toMatchObject({ run: 77, current: seen[3], recent: seen.slice(0, 3) });

  const next = seen[3] === 'dorm' ? show(scene(5)) : seen[3];
  expect(next).not.toBe('dorm');
  act(() => { container.querySelector('img')!.dispatchEvent(new Event('error')); });
  expect(container.querySelector('img')!.getAttribute('src')).toMatch(/art\/places\/dorm\.jpg$/);
});
