import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { EndingScreen } from '../src/components/EndingScreen';
import { rollLife } from '../src/game/create';
import { startGame } from '../src/game/engine';
import { clearGame, loadGame, saveGame } from '../src/game/save';
import { gpaText } from '../src/game/text';
import type { GameState } from '../src/game/types';
import { MemoryStorage, plain, playToEnd } from './helpers';
import { I18nProvider } from '../src/i18n/react';

const FINISHED_SEED = 42;
const NEW_SEED = 4242;

let finished: GameState;

beforeAll(() => {
  finished = playToEnd(startGame(rollLife(FINISHED_SEED)));
});

beforeEach(() => {
  (globalThis as { localStorage?: Storage }).localStorage = new MemoryStorage();
});

describe('Start a New Life after the ending', () => {
  it('keeps the outcome on screen and leaves the finished save in place', () => {
    expect(['ending', 'dead']).toContain(finished.phase);
    expect(finished.ending).not.toBeNull();
    expect(finished.beatIndex).toBeGreaterThan(0);
    saveGame(finished);

    const html = renderToStaticMarkup(
      createElement(I18nProvider, null, createElement(EndingScreen, {
        ending: finished.ending!,
        onNewLife: () => undefined,
      })),
    );

    expect(html).toContain('Start a New Life');
    expect(html).not.toContain('Live another life');
    expect(html.match(/<button/g)).toHaveLength(1);
    const story = html.slice(html.indexOf('card-scroll'), html.indexOf('ending-actions'));
    expect(story).not.toContain('Start a New Life');
    expect(html.indexOf('ending-actions')).toBeLessThan(html.indexOf('Start a New Life'));
    expect(html).toContain(plain(finished.ending!.headline));
    expect(html).toContain(`GPA</dt><dd>${gpaText(finished.ending!.gpa)}</dd>`);
    expect(html).toContain(plain(finished.ending!.major));

    const saved = loadGame();
    expect(saved?.seed).toBe(finished.seed);
    expect(saved?.gpa).toBe(finished.gpa);
    expect(saved?.money).toBe(finished.money);
    expect(saved?.debt).toBe(finished.debt);
    expect(saved?.seen).toEqual(finished.seen);
    expect(saved?.cast.friend).toEqual(finished.cast.friend);
    expect(saved?.phase).toBe(finished.phase);
  });

  it('a newly started game does not inherit the finished run', () => {
    saveGame(finished);
    const draft = rollLife(NEW_SEED);
    const fresh = startGame(draft);
    // Start Life is what replaces the one browser save. Opening character creation does not.
    clearGame();
    const next = startGame(draft);
    saveGame(next);

    expect(next.phase).toBe('play');
    expect(next.beatIndex).toBe(0);
    expect(next.time.year).toBe(1);
    expect(next.gpa).toBeNull();
    expect(next.credits).toBe(0);
    expect(next.applications).toBe(0);
    expect(next.seen).toEqual(fresh.seen);
    expect(next.memories).toEqual(fresh.memories);
    expect(next.queue).toEqual(fresh.queue);
    expect(finished.seen.length).toBeGreaterThan(next.seen.length);
    expect(next.money).toBe(fresh.money);
    expect(next.debt).toBe(fresh.debt);
    expect(next.cast).toEqual(fresh.cast);
    expect(next.currentEventId).toBe(fresh.currentEventId);
    expect(next.seed).toBe(NEW_SEED);
    expect(next.seed).not.toBe(finished.seed);
    expect(next.character.name).toBe(draft.name);
    expect(next.character.name).not.toBe(finished.character.name);
    expect(next.gpa).not.toBe(finished.gpa);
    expect(next.seen).not.toEqual(finished.seen);
    expect(next.cast.friend).not.toEqual(finished.cast.friend);
    expect(next.money).not.toBe(finished.money);

    const saved = loadGame();
    expect(saved?.seed).toBe(next.seed);
    expect(saved?.gpa).toBeNull();
    expect(saved?.money).toBe(next.money);
    expect(saved?.debt).toBe(next.debt);
    expect(saved?.seen).toEqual(next.seen);
    expect(saved?.currentEventId).toBe(next.currentEventId);
    expect(saved?.character.name).toBe(draft.name);
    expect(saved?.cast.friend).toEqual(next.cast.friend);
  });
});
