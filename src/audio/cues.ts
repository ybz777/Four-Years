import { useEffect, useRef } from 'react';
import type { Choice } from '../game/events/types';
import type { GameState } from '../game/types';
import type { SfxId } from './catalog';
import { AudioDirector } from './director';
import { audio } from './manager';

export { getAudioSettings, setAudioSettings, subscribeAudio, type AudioSettings } from './settings';

/** Call from a user gesture (browsers block audio until then). Starts the soundtrack. */
export function unlockAudio(): void {
  audio.unlock(true);
}

export function playSfx(id: SfxId): void {
  audio.sfx(id);
}

const director = new AudioDirector();

export function playChoice(before: GameState, after: GameState, choice: Choice): void {
  director.choice(before, after, choice);
}

/** Follows the game on the play screen. */
export function useGameAudio(state: GameState): void {
  useEffect(() => {
    director.sync(state);
  }, [state]);
  useEffect(() => () => director.leave(), []);
}

/** Plays open and close sounds when an overlay changes. */
export function useOverlayAudio(open: boolean): void {
  const was = useRef(open);
  useEffect(() => {
    if (was.current === open) return;
    was.current = open;
    audio.sfx(open ? 'menu-open' : 'menu-close');
  }, [open]);
}

/** App-wide audio: first-gesture unlock, button clicks, and the menu soundtrack. */
export function useAppAudio(inGame: boolean): void {
  useEffect(() => {
    const unlock = (event: Event) => audio.unlock(event.type === 'pointerdown');
    // React has applied the click's state change by the time this runs.
    const settle = () => window.setTimeout(() => audio.startPending(), 0);
    const click = (event: MouseEvent) => {
      const target = event.target instanceof Element ? event.target.closest('button, input[type="checkbox"], select') : null;
      if (!target || target.matches('.choice, :disabled')) return;
      audio.sfx('click');
    };
    window.addEventListener('pointerdown', unlock, true);
    window.addEventListener('keydown', unlock, true);
    window.addEventListener('click', click, true);
    window.addEventListener('click', settle);
    if (import.meta.env.DEV) (window as unknown as { fourYearsAudio?: typeof audio }).fourYearsAudio = audio;
    return () => {
      window.removeEventListener('pointerdown', unlock, true);
      window.removeEventListener('keydown', unlock, true);
      window.removeEventListener('click', click, true);
      window.removeEventListener('click', settle);
    };
  }, []);
  useEffect(() => {
    if (inGame) return;
    audio.resumeMusic();
    audio.setMood('title', true);
  }, [inGame]);
}
