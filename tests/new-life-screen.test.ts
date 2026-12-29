/** @vitest-environment happy-dom */
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../src/App';
import { rollLife } from '../src/game/create';
import { startGame } from '../src/game/engine';
import { graduationOf } from '../src/game/graduation';
import { loadGame, SAVE_KEY, saveGame } from '../src/game/save';
import type { GameState } from '../src/game/types';
import { MemoryStorage, plain, playToEnd } from './helpers';
import { I18nProvider } from '../src/i18n/react';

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

let finished: GameState;
let root: Root | null = null;
let container: HTMLDivElement | null = null;

beforeAll(() => {
  finished = playToEnd(startGame(rollLife(42)));
});

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  (globalThis as { localStorage?: Storage }).localStorage = new MemoryStorage();
});

function buttonNamed(text: string): HTMLButtonElement | undefined {
  return [...document.querySelectorAll('button')].find((button) => button.textContent === text);
}

describe('Ending screen Start a New Life button', () => {
  it('is rendered outside the scrolling story and opens character creation without clearing the save', async () => {
    expect(finished.ending).not.toBeNull();
    saveGame(finished);

    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    await act(async () => {
      root?.render(createElement(I18nProvider, null, createElement(App)));
    });

    const continueButton = [...document.querySelectorAll('button')].find((button) =>
      button.textContent?.startsWith('Continue'),
    );
    expect(continueButton).toBeTruthy();
    await act(async () => {
      continueButton?.click();
    });

    const graduation = graduationOf(finished)!;
    if (graduation.graduated) {
      await act(async () => {
        buttonNamed('Receive your diploma')?.click();
      });
      expect(document.querySelector('.diploma-reveal')?.textContent).toContain(finished.character.name);
    }
    await act(async () => {
      buttonNamed('See your four years')?.click();
    });

    const start = buttonNamed('Start a New Life');
    expect(start).toBeTruthy();
    expect(buttonNamed('Live another life')).toBeUndefined();
    expect(document.querySelectorAll('.ending-actions button')).toHaveLength(graduation.graduated ? 2 : 1);
    const card = start?.closest('.card');
    const story = card?.querySelector('.card-scroll');
    expect(card).toBeTruthy();
    expect(story).toBeTruthy();
    expect(story?.contains(start ?? null)).toBe(false);
    expect(start?.closest('.ending-actions')).toBeTruthy();
    expect(document.body.textContent).toContain(plain(finished.ending!.headline));
    expect(document.body.textContent).toContain('GPA');
    expect(document.body.textContent).toContain('Major events');

    await act(async () => {
      start?.click();
    });

    expect(document.body.textContent).toContain('Choose a save slot');
    await act(async () => {
      buttonNamed('Start a new life in slot 2')?.click();
    });

    expect(document.body.textContent).toContain('Roll a life');
    expect(buttonNamed('Start Life')).toBeTruthy();
    expect(document.body.textContent).not.toContain(finished.character.name);
    const saved = loadGame();
    expect(saved?.seed).toBe(finished.seed);
    expect(saved?.gpa).toBe(finished.gpa);
    expect(saved?.money).toBe(finished.money);
    expect(saved?.phase).toBe(finished.phase);
    expect(localStorage.getItem(SAVE_KEY)).toContain(`"seed":${finished.seed}`);

    await act(async () => {
      root?.unmount();
    });
    container.remove();
    root = null;
    container = null;
  });
});
