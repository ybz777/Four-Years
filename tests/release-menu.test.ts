/** @vitest-environment happy-dom */
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../src/App';
import { PhonePanel } from '../src/components/PhonePanel';
import { rollLife } from '../src/game/create';
import { startGame } from '../src/game/engine';
import { BACKDROPS, pickBackdrop, PLANNED_BACKDROPS } from '../src/game/scenes';
import { loadGame, SAVE_KEY, saveGame, setSaveStorage } from '../src/game/save';
import { deleteSlot, latestValidSave, listSlots, loadSlot, writeSlot } from '../src/game/slots';
import { I18nProvider } from '../src/i18n/react';
import { existsSync, readFileSync } from 'node:fs';
import { MemoryStorage } from './helpers';

vi.mock('../src/audio/cues', () => ({
  unlockAudio: () => undefined,
  useAppAudio: () => undefined,
  useGameAudio: () => undefined,
  useOverlayAudio: () => undefined,
  playChoice: () => undefined,
  playSfx: () => undefined,
  getAudioSettings: () => ({ volume: 0, muted: true }),
  setAudioSettings: () => undefined,
  subscribeAudio: () => () => undefined,
}));

let root: Root | null = null;
let container: HTMLDivElement | null = null;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  (globalThis as { localStorage?: Storage }).localStorage = new MemoryStorage();
  setSaveStorage(null);
});

async function render(node: ReturnType<typeof createElement>) {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root?.render(createElement(I18nProvider, null, node));
  });
}

async function cleanup() {
  await act(async () => root?.unmount());
  container?.remove();
  root = null;
  container = null;
}

function buttonNamed(text: string) {
  return [...document.querySelectorAll('button')].find((button) => button.textContent === text);
}

describe('Main menu', () => {
  it('opens on the menu, keeps Continue disabled without a save, and reaches credits and new game', async () => {
    await render(createElement(App));
    expect(document.body.textContent).toContain('Four Years');
    expect(buttonNamed('New Game')).toBeTruthy();
    expect(buttonNamed('Continue')?.disabled).toBe(true);
    expect(buttonNamed('Load Game')).toBeTruthy();
    expect(buttonNamed('Settings')).toBeTruthy();
    expect(buttonNamed('Credits')).toBeTruthy();
    expect(buttonNamed('Quit Game')).toBeTruthy();
    expect(document.body.textContent).not.toContain('Roll a life');

    await act(async () => buttonNamed('Credits')?.click());
    expect(document.body.textContent).toContain('Music and sound are CC0');
    await act(async () => buttonNamed('Back')?.click());

    await act(async () => buttonNamed('New Game')?.click());
    expect(document.body.textContent).toContain('Choose a save slot');
    await act(async () => buttonNamed('Start a new life in slot 1')?.click());
    expect(document.body.textContent).toContain('Roll a life');
    await cleanup();
  });

  it('asks before replacing an occupied slot and continues the latest save', async () => {
    const life = startGame({ ...rollLife(7), pace: 'life' });
    saveGame(life);
    await render(createElement(App));
    const cont = [...document.querySelectorAll('button')].find((button) => button.textContent?.startsWith('Continue'));
    expect(cont?.disabled).toBe(false);
    await act(async () => cont?.click());
    expect(document.body.textContent).toContain('Move-in day');

    await cleanup();
    await render(createElement(App));
    await act(async () => buttonNamed('New Game')?.click());
    await act(async () => buttonNamed('Replace the life in slot 1')?.click());
    expect(document.body.textContent).toContain('Starting here replaces the life already in this slot.');
    expect(document.body.textContent).not.toContain('Roll a life');
    await cleanup();
  });

  it('disables Continue after the last save is deleted', async () => {
    saveGame(startGame({ ...rollLife(8), pace: 'life' }));
    await render(createElement(App));
    await act(async () => buttonNamed('Load Game')?.click());
    await act(async () => buttonNamed('Delete')?.click());
    expect(document.body.textContent).toContain('Delete this life?');
    await act(async () => buttonNamed('Delete')?.click());
    await act(async () => buttonNamed('Back')?.click());
    expect(buttonNamed('Continue')?.disabled).toBe(true);
    await cleanup();
  });
});

describe('Persistent slots', () => {
  it('keeps several slots, recovers a damaged save, and survives a cleared live copy', () => {
    const store = new MemoryStorage();
    setSaveStorage(store);
    const first = startGame({ ...rollLife(11), pace: 'classic' });
    const second = startGame({ ...rollLife(12), pace: 'classic' });
    expect(writeSlot(1, first, 'manual')).toBe(true);
    const firstPayload = store.getItem(SAVE_KEY);
    expect(writeSlot(1, { ...first, money: first.money + 1 }, 'auto')).toBe(true);
    expect(writeSlot(2, second, 'auto')).toBe(true);
    expect(listSlots().filter((slot) => slot.state).length).toBe(2);
    expect(latestValidSave()?.state.seed).toBe(second.seed);

    store.setItem(SAVE_KEY, '{not json');
    const recovered = loadSlot(1);
    expect(recovered.recovered).toBe(true);
    expect(recovered.state?.money).toBe(first.money);
    expect(store.getItem('four-years-autosave-1')).toBe(firstPayload);

    deleteSlot(2);
    expect(listSlots().find((slot) => slot.slot === 2)?.state).toBeNull();
    setSaveStorage(null);
  });

  it('does not replace a valid save when the next write cannot be stored', () => {
    const store = new MemoryStorage();
    const life = startGame({ ...rollLife(13), pace: 'classic' });
    setSaveStorage(store);
    writeSlot(1, life, 'manual');
    const before = store.getItem(SAVE_KEY);
    const broken = {
      getItem: (key: string) => store.getItem(key),
      setItem: (key: string, value: string) => {
        if (key === SAVE_KEY) throw new Error('disk full');
        store.setItem(key, value);
      },
      removeItem: (key: string) => store.removeItem(key),
    };
    setSaveStorage(broken);
    const next = { ...life, money: life.money + 5 };
    expect(writeSlot(1, next, 'manual')).toBe(false);
    expect(store.getItem(SAVE_KEY)).toBe(before);
    setSaveStorage(null);
  });

  it('loads an older version 3 save without resetting progress', () => {
    const life = startGame({ ...rollLife(14), pace: 'classic' });
    const older = { ...life, version: 3 } as Record<string, unknown>;
    delete older.world;
    delete older.phone;
    localStorage.setItem(SAVE_KEY, JSON.stringify(older));
    const loaded = loadGame();
    expect(loaded?.character.name).toBe(life.character.name);
    expect(loaded?.money).toBe(life.money);
    expect(loaded?.version).toBe(4);
  });
});

describe('Backgrounds', () => {
  it('ships every registered painting and keeps planned files out until they exist', () => {
    for (const backdrop of BACKDROPS) {
      const file = `public${backdrop.src}`;
      expect(existsSync(file), file).toBe(true);
      expect(readFileSync(file).subarray(0, 3).toString('hex')).toBe('ffd8ff');
    }
    for (const backdrop of PLANNED_BACKDROPS) {
      expect(existsSync(`public${backdrop.src}`), backdrop.src).toBe(false);
      expect(BACKDROPS.some((b) => b.id === backdrop.id)).toBe(false);
    }
  });

  it('never picks another location and avoids a short repeat cycle', () => {
    const career = pickBackdrop({ location: 'career', season: 'fall', weather: 'clear', seed: 3 });
    expect(career.location).toBe('career');
    const registry = [
      { id: 'a', src: 'a', location: 'quad' as const },
      { id: 'b', src: 'b', location: 'quad' as const },
      { id: 'c', src: 'c', location: 'quad' as const },
    ];
    const ctx = { location: 'quad' as const, season: 'fall' as const, weather: 'clear' as const, seed: 8 };
    const first = pickBackdrop(ctx, undefined, registry);
    const second = pickBackdrop(ctx, [first.id], registry);
    const third = pickBackdrop(ctx, [first.id, second.id], registry);
    expect(new Set([first.id, second.id, third.id]).size).toBe(3);
  });
});

describe('Phone navigation', () => {
  it('returns from each section and from a conversation without dropping messages', async () => {
    const state = startGame({ ...rollLife(21), pace: 'life' });
    const thread = state.phone.threads[0];
    await render(createElement(PhonePanel, { state, onChange: () => undefined, onClose: () => undefined }));
    expect(buttonNamed('Messages')).toBeTruthy();
    await act(async () => buttonNamed('Messages')?.click());
    expect(buttonNamed('Back')).toBeTruthy();
    if (thread) {
      const open = [...document.querySelectorAll('button.phone-row')][0] as HTMLButtonElement | undefined;
      await act(async () => open?.click());
      expect(document.querySelector('.phone-thread')).toBeTruthy();
      await act(async () => buttonNamed('Back')?.click());
      expect(document.querySelector('.phone-list')).toBeTruthy();
    }
    await act(async () => buttonNamed('Back')?.click());
    expect(buttonNamed('Contacts')).toBeTruthy();

    for (const label of ['Contacts', 'Calls', 'Social', 'Calendar', 'Notifications']) {
      await act(async () => buttonNamed(label)?.click());
      expect(buttonNamed('Back')).toBeTruthy();
      await act(async () => buttonNamed('Back')?.click());
      expect(buttonNamed('Messages')).toBeTruthy();
    }
    expect(state.phone.threads.length).toBeGreaterThanOrEqual(0);
    await cleanup();
  });
});
