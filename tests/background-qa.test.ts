import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { rollLife } from '../src/game/create';
import { continueGame, startGame } from '../src/game/engine';
import { seasonFor } from '../src/game/locations';
import { BACKDROPS, backdropContext, pickBackdrop } from '../src/game/scenes';
import type { LocationId } from '../src/game/types';
import { firstSafeChoice, mustChoose } from './helpers';

const LOCATIONS: LocationId[] = [
  'quad', 'dorm', 'library', 'lecture', 'dining', 'store', 'apartment',
  'career', 'party', 'street', 'cafe', 'graduation', 'clinic', 'office', 'bus',
];

describe('Background selection QA', () => {
  it('keeps every location on its own painting and ships that file', () => {
    for (const location of LOCATIONS) {
      const picked = pickBackdrop({ location, season: 'fall', weather: 'clear', seed: 11 });
      expect(picked.location).toBe(location);
      expect(existsSync(`public${picked.src}`), picked.src).toBe(true);
    }
  });

  it('does not send classroom, housing, career, or party scenes to another category', () => {
    expect(pickBackdrop({ location: 'lecture', season: 'fall', weather: 'clear', category: 'academic', seed: 2 }).src).toBe('/art/places/lecture.jpg');
    expect(pickBackdrop({ location: 'dorm', season: 'winter', weather: 'snow', seed: 2 }).src).toBe('/art/places/dorm.jpg');
    expect(pickBackdrop({ location: 'career', season: 'spring', weather: 'rain', category: 'career', seed: 2 }).src).toBe('/art/places/career.jpg');
    expect(pickBackdrop({ location: 'party', season: 'fall', weather: 'night', category: 'social', seed: 2 }).src).toBe('/art/places/party.jpg');
  });

  it('keeps the graduation painting for ceremony and diploma moments', () => {
    const ceremony = pickBackdrop({ location: 'graduation', season: 'spring', weather: 'golden', moment: 'ceremony', seed: 1 });
    const diploma = pickBackdrop({ location: 'graduation', season: 'spring', weather: 'golden', moment: 'diploma', seed: 1 });
    expect(ceremony.id).toBe('graduation');
    expect(diploma.id).toBe('graduation');
  });

  it('falls back to the location painting when a requested file is missing from the registry', () => {
    const picked = pickBackdrop(
      { location: 'lecture', season: 'fall', weather: 'clear', event: 'daily-exam', seed: 5 },
      undefined,
      BACKDROPS,
    );
    expect(picked.location).toBe('lecture');
    expect(existsSync(`public${picked.src}`)).toBe(true);
  });

  it('uses season and weather tags when a matching painting is registered', () => {
    const registry = [
      { id: 'quad', src: '/art/places/quad.jpg', location: 'quad' as const, outdoor: true },
      { id: 'quad-winter', src: '/art/places/quad.jpg', location: 'quad' as const, seasons: ['winter' as const], outdoor: true },
      { id: 'quad-rain', src: '/art/places/quad.jpg', location: 'quad' as const, weather: ['rain' as const], outdoor: true },
    ];
    expect(pickBackdrop({ location: 'quad', season: 'winter', weather: 'snow', seed: 3 }, undefined, registry).id).toBe('quad-winter');
    expect(pickBackdrop({ location: 'quad', season: 'fall', weather: 'rain', seed: 3 }, undefined, registry).id).toBe('quad-rain');
    expect(pickBackdrop({ location: 'quad', season: 'fall', weather: 'clear', seed: 3 }, undefined, registry).id).toBe('quad');
  });

  it('keeps a played life on paintings that match each scene location', () => {
    let state = startGame({ ...rollLife(19), pace: 'life' });
    const seen: string[] = [];
    for (let step = 0; step < 24 && state.phase !== 'ending' && state.phase !== 'dead'; step += 1) {
      if (state.phase === 'play') {
        const context = backdropContext(state);
        const picked = pickBackdrop(context, seen);
        expect(picked.location).toBe(state.sceneLocation);
        expect(existsSync(`public${picked.src}`), picked.src).toBe(true);
        seen.push(picked.id);
        state = mustChoose(state, firstSafeChoice(state));
      } else {
        state = continueGame(state);
      }
    }
    expect(seasonFor(state.time.term, state.time.week)).toBeTruthy();
    expect(seen.length).toBeGreaterThan(4);
  });
});
