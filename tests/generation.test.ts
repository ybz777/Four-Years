import { describe, expect, it } from 'vitest';
import { plain } from './helpers';
import {
  draftProblem,
  ORDINARY_BACKGROUNDS,
  rollLife,
  shuffleTraits,
  toCustom,
  withBackground,
  withCoreTrait,
  withMajor,
} from '../src/game/create';
import { startGame } from '../src/game/engine';
import { CORE_TRAITS, isCoreTrait, SECONDARY_TRAITS, TRAITS } from '../src/game/traits';
import type { BackgroundId, LifeDraft } from '../src/game/types';

const SEEDS = 10_000;

describe('Random character generation', () => {
  const drafts: LifeDraft[] = [];
  for (let seed = 1; seed <= SEEDS; seed += 1) drafts.push(rollLife(seed));

  it(`wealthy appears in about 4% of ${SEEDS.toLocaleString()} seeds (accepted range 3–5%)`, () => {
    const counts = new Map<BackgroundId, number>();
    for (const draft of drafts) counts.set(draft.backgroundId, (counts.get(draft.backgroundId) ?? 0) + 1);
    const wealthy = (counts.get('wealthy') ?? 0) / SEEDS;
    expect(wealthy).toBeGreaterThanOrEqual(0.03);
    expect(wealthy).toBeLessThanOrEqual(0.05);
    for (const id of ORDINARY_BACKGROUNDS) {
      const share = (counts.get(id) ?? 0) / SEEDS;
      expect(share, id).toBeGreaterThan(0.22);
      expect(share, id).toBeLessThan(0.26);
    }
  });

  it('every randomized character has exactly one core trait, in slot 1, and is locked', () => {
    const coreCounts = new Map<string, number>();
    for (const draft of drafts) {
      expect(draft.origin).toBe('random');
      expect(new Set(draft.traitIds).size).toBe(3);
      expect(isCoreTrait(draft.traitIds[0])).toBe(true);
      expect(draft.traitIds.filter((id) => isCoreTrait(id))).toHaveLength(1);
      expect(draft.traitIds.includes('impulsive') && draft.traitIds.includes('disciplined')).toBe(false);
      coreCounts.set(draft.traitIds[0], (coreCounts.get(draft.traitIds[0]) ?? 0) + 1);
    }
    for (const core of CORE_TRAITS) {
      const share = (coreCounts.get(core) ?? 0) / SEEDS;
      expect(share, core).toBeGreaterThan(0.23);
      expect(share, core).toBeLessThan(0.27);
    }
  });

  it('is deterministic per seed', () => {
    expect(rollLife(777)).toEqual(rollLife(777));
  });

  it('has 17 traits: 4 core and the 13 existing secondary traits', () => {
    expect(TRAITS).toHaveLength(17);
    expect(SECONDARY_TRAITS).toHaveLength(13);
    expect(CORE_TRAITS).toEqual(['introverted', 'ambitious', 'impulsive', 'disciplined']);
  });
});

describe('Locking and custom characters', () => {
  const wealthyRoll = (() => {
    for (let seed = 1; ; seed += 1) {
      const draft = rollLife(seed);
      if (draft.backgroundId === 'wealthy') return draft;
    }
  })();

  it('a randomized draft cannot have its traits, background, or major edited', () => {
    expect(withBackground(wealthyRoll, 'low')).toBe(wealthyRoll);
    expect(withCoreTrait(wealthyRoll, 'disciplined')).toBe(wealthyRoll);
    expect(shuffleTraits(wealthyRoll)).toBe(wealthyRoll);
    expect(withMajor(wealthyRoll, 'art')).toBe(wealthyRoll);
  });

  it('a randomized wealthy character can start the game', () => {
    expect(startGame(wealthyRoll).character).toMatchObject({ backgroundId: 'wealthy', origin: 'random' });
  });

  it('wealthy cannot be chosen manually', () => {
    const custom = toCustom(wealthyRoll);
    expect(custom.origin).toBe('custom');
    expect(custom.backgroundId).toBe('middle');
    expect(withBackground(custom, 'wealthy').backgroundId).toBe('middle');
    expect(withBackground(custom, 'low').backgroundId).toBe('low');
    expect(() => startGame({ ...custom, backgroundId: 'wealthy' })).toThrow(/only available through Randomize/);
  });

  it('custom creation picks the core trait directly and keeps exactly one', () => {
    const custom = toCustom(rollLife(5));
    for (const core of CORE_TRAITS) {
      const next = withCoreTrait(custom, core);
      expect(next.traitIds[0]).toBe(core);
      expect(next.traitIds.filter((id) => isCoreTrait(id))).toHaveLength(1);
    }
    const shuffled = shuffleTraits(withCoreTrait(custom, 'introverted'));
    expect(shuffled.traitIds[0]).toBe('introverted');
    expect(shuffled.traitIds.filter((id) => isCoreTrait(id))).toHaveLength(1);
  });
});

describe('Start Life validation', () => {
  it('a randomized draft and a custom draft are both complete and start a game that keeps every attribute', () => {
    for (const draft of [rollLife(42), withCoreTrait(withBackground(toCustom(rollLife(43)), 'low'), 'introverted')]) {
      expect(draftProblem(draft)).toBeNull();
      const state = startGame(draft);
      expect(state.phase).toBe('play');
      expect(state.currentEventId).toBe('move-in');
      expect(state.character).toMatchObject({
        name: draft.name,
        pronouns: draft.pronouns,
        majorId: draft.majorId,
        backgroundId: draft.backgroundId,
        traitIds: draft.traitIds,
        origin: draft.origin,
      });
    }
  });

  it('reports incomplete drafts instead of starting', () => {
    const draft = toCustom(rollLife(44));
    expect(plain(draftProblem({ ...draft, name: '   ' }))).toBe('Enter a name to start.');
    expect(plain(draftProblem({ ...draft, backgroundId: 'wealthy' }))).toBe('Choose an economic background.');
    expect(plain(draftProblem({ ...draft, traitIds: ['night-owl', 'blunt', 'optimistic'] }))).toBe('Choose one core personality trait.');
    expect(plain(draftProblem({ ...draft, traitIds: ['ambitious', 'ambitious', 'blunt'] }))).toBe('The character needs three different traits.');
    // A randomized wealthy draft is valid: wealthy is only blocked for custom characters.
    expect(draftProblem({ ...rollLife(45), backgroundId: 'wealthy' })).toBeNull();
  });
});
