import { backgroundById } from './backgrounds';
import { majorById, MAJORS } from './majors';
import { rollPerson } from './names';
import { makeRng, type Rng } from './rng';
import { CORE_TRAITS, isCoreTrait, SECONDARY_TRAITS, type CoreTraitId } from './traits';
import type { BackgroundId, LifeDraft, MajorId, PortraitSpec, PronounId, TraitId } from './types';

import { t } from '../i18n/text';
/** The four ordinary backgrounds, which custom characters may choose. */
export const ORDINARY_BACKGROUNDS: BackgroundId[] = ['low', 'lower-middle', 'middle', 'upper-middle'];

/** Planned random weights: wealthy 4%, each ordinary background 24%. */
export const WEALTHY_CHANCE = 0.04;

export function luckFor(seed: number): number {
  return makeRng(seed ^ 0x85ebca6b).int(-4, 4);
}

export function carFor(backgroundId: BackgroundId, seed: number): boolean {
  const rng = makeRng((seed ^ 0x9e3779b9) >>> 0);
  return rng.chance(backgroundById(backgroundId).carChance);
}

export function rollBackground(rng: Rng): BackgroundId {
  const roll = rng.next();
  if (roll < WEALTHY_CHANCE) return 'wealthy';
  const share = (1 - WEALTHY_CHANCE) / ORDINARY_BACKGROUNDS.length;
  const index = Math.min(ORDINARY_BACKGROUNDS.length - 1, Math.floor((roll - WEALTHY_CHANCE) / share));
  return ORDINARY_BACKGROUNDS[index] as BackgroundId;
}

function newSeed(): number {
  return (Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0;
}

/**
 * A randomized character: one core trait in slot 1 (each with probability 1/4), two of the
 * 13 secondary traits, a random major, and a weighted background. Deterministic per seed.
 * Randomized characters are locked: their traits and background cannot be edited.
 */
export function rollLife(seed = newSeed()): LifeDraft {
  const rng = makeRng(seed);
  const core = rng.pick(CORE_TRAITS);
  const pool = [...SECONDARY_TRAITS];
  const secondary: TraitId[] = [];
  while (secondary.length < 2) {
    const picked = pool.splice(rng.int(0, pool.length - 1), 1)[0];
    if (picked) secondary.push(picked);
  }
  const major = rng.pick(MAJORS).id;
  const backgroundId = rollBackground(rng);
  const person = rollPerson(rng, new Set());
  return {
    name: person.name,
    pronouns: person.pronouns,
    majorId: major,
    backgroundId,
    traitIds: [core, secondary[0] as TraitId, secondary[1] as TraitId],
    seed,
    portrait: person.portrait,
    hasCar: carFor(backgroundId, seed),
    luck: luckFor(seed),
    origin: 'random',
  };
}

/**
 * Why a draft cannot start a game yet, or null when it is complete. Checked before Start Life.
 */
export function draftProblem(draft: LifeDraft): string | null {
  if (!draft.name.trim()) return t('Enter a name to start.');
  if (!MAJORS.some((major) => major.id === draft.majorId)) return t('Choose a major.');
  if (draft.traitIds.length !== 3 || new Set(draft.traitIds).size !== 3) return t('The character needs three different traits.');
  if (draft.traitIds.filter((id) => isCoreTrait(id)).length !== 1) return t('Choose one core personality trait.');
  if (draft.origin === 'custom' && !ORDINARY_BACKGROUNDS.includes(draft.backgroundId)) return t('Choose an economic background.');
  return null;
}

/** Switches a draft to custom editing. A wealthy roll falls back to middle class. */
export function toCustom(draft: LifeDraft): LifeDraft {
  const backgroundId = draft.backgroundId === 'wealthy' ? 'middle' : draft.backgroundId;
  return { ...draft, origin: 'custom', backgroundId, hasCar: carFor(backgroundId, draft.seed) };
}

const locked = (draft: LifeDraft) => draft.origin === 'random';

/** Replaces one secondary trait (slot 2 or 3). The core trait is chosen with withCoreTrait. */
export function shuffleTraits(draft: LifeDraft): LifeDraft {
  if (locked(draft)) return draft;
  const rng = makeRng((Math.floor(Math.random() * 0xffffffff) ^ draft.seed) >>> 0);
  const pool = SECONDARY_TRAITS.filter((id) => !draft.traitIds.includes(id));
  const next = rng.pick(pool);
  const slot = rng.int(1, 2);
  const traitIds: [TraitId, TraitId, TraitId] = [...draft.traitIds];
  traitIds[slot] = next;
  return { ...draft, traitIds };
}

export function withCoreTrait(draft: LifeDraft, core: CoreTraitId): LifeDraft {
  if (locked(draft)) return draft;
  const traitIds: [TraitId, TraitId, TraitId] = [...draft.traitIds];
  traitIds[0] = core;
  // Keep exactly one core trait: replace any core trait in slots 2–3.
  for (const slot of [1, 2] as const) {
    if (isCoreTrait(traitIds[slot])) {
      traitIds[slot] = SECONDARY_TRAITS.find((id) => !traitIds.includes(id)) as TraitId;
    }
  }
  return { ...draft, traitIds };
}

export function withMajor(draft: LifeDraft, majorId: MajorId): LifeDraft {
  if (locked(draft)) return draft;
  return { ...draft, majorId };
}

export function withBackground(draft: LifeDraft, backgroundId: BackgroundId): LifeDraft {
  if (locked(draft) || !ORDINARY_BACKGROUNDS.includes(backgroundId)) return draft;
  return { ...draft, backgroundId, hasCar: carFor(backgroundId, draft.seed) };
}

export function withPronouns(draft: LifeDraft, pronouns: PronounId): LifeDraft {
  if (locked(draft)) return draft;
  return { ...draft, pronouns };
}

export function withName(draft: LifeDraft, name: string): LifeDraft {
  return { ...draft, name };
}

export function withPortrait(draft: LifeDraft, portrait: PortraitSpec): LifeDraft {
  return { ...draft, portrait };
}

export function majorBlurb(id: MajorId): string {
  return majorById(id).blurb;
}
