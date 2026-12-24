import type { GameState, TraitId } from './types';

import { t } from '../i18n/text';
export interface TraitDef {
  id: TraitId;
  name: string;
  blurb: string;
  stressMul: number;
  study: number;
  socialMul: number;
  spendMul: number;
  startStress: number;
  startHappiness: number;
  startSkills: number;
}

export const TRAITS: TraitDef[] = [
  {
    id: 'night-owl',
    name: t('Night owl'),
    blurb: t('Your best ideas arrive after the library should have closed.'),
    stressMul: 1,
    study: 1,
    socialMul: 1,
    spendMul: 1,
    startStress: 2,
    startHappiness: 0,
    startSkills: 0,
  },
  {
    id: 'people-pleaser',
    name: t('People pleaser'),
    blurb: t('You say yes, then meet yourself later, tired.'),
    stressMul: 1.12,
    study: -1,
    socialMul: 1.15,
    spendMul: 1.05,
    startStress: 4,
    startHappiness: 2,
    startSkills: 0,
  },
  {
    id: 'ambitious',
    name: t('Ambitious'),
    blurb: t('You want a life that looks like a plan. Plans keep moving.'),
    stressMul: 1.08,
    study: 2,
    socialMul: 1,
    spendMul: 1,
    startStress: 4,
    startHappiness: 0,
    startSkills: 2,
  },
  {
    id: 'anxious',
    name: t('Anxious'),
    blurb: t('You prepare for disasters. Some of them happen. Some you invented.'),
    stressMul: 1.28,
    study: 2,
    socialMul: 0.9,
    spendMul: 1,
    startStress: 10,
    startHappiness: -4,
    startSkills: 0,
  },
  {
    id: 'charming',
    name: t('Charming'),
    blurb: t('People remember you. You are still not sure for what.'),
    stressMul: 0.95,
    study: 0,
    socialMul: 1.25,
    spendMul: 1.08,
    startStress: -2,
    startHappiness: 4,
    startSkills: 0,
  },
  {
    id: 'blunt',
    name: t('Blunt'),
    blurb: t('You tell the truth a half-second before the room is ready.'),
    stressMul: 0.92,
    study: 0,
    socialMul: 0.88,
    spendMul: 1,
    startStress: -2,
    startHappiness: 0,
    startSkills: 1,
  },
  {
    id: 'frugal',
    name: t('Frugal'),
    blurb: t('You can smell a fee. You still sometimes pay it.'),
    stressMul: 1,
    study: 0,
    socialMul: 0.95,
    spendMul: 0.72,
    startStress: 0,
    startHappiness: 0,
    startSkills: 0,
  },
  {
    id: 'impulsive',
    name: t('Impulsive'),
    blurb: t('Some of your best stories start with a terrible idea.'),
    stressMul: 1,
    study: -1,
    socialMul: 1.05,
    spendMul: 1.12,
    startStress: 0,
    startHappiness: 3,
    startSkills: 0,
  },
  {
    id: 'bookish',
    name: t('Bookish'),
    blurb: t('The library is not an escape. It is a habitat.'),
    stressMul: 0.96,
    study: 3,
    socialMul: 0.9,
    spendMul: 0.95,
    startStress: 0,
    startHappiness: 1,
    startSkills: 2,
  },
  {
    id: 'resilient',
    name: t('Resilient'),
    blurb: t('You bend further than people expect, and you notice when you do.'),
    stressMul: 0.78,
    study: 1,
    socialMul: 1,
    spendMul: 1,
    startStress: -4,
    startHappiness: 2,
    startSkills: 0,
  },
  {
    id: 'competitive',
    name: t('Competitive'),
    blurb: t('A curve is a story, and you would like a better part.'),
    stressMul: 1.1,
    study: 2,
    socialMul: 0.92,
    spendMul: 1,
    startStress: 4,
    startHappiness: 0,
    startSkills: 1,
  },
  {
    id: 'lonely',
    name: t('Easily lonely'),
    blurb: t('A full room can still leave you looking for one person.'),
    stressMul: 1.08,
    study: 0,
    socialMul: 1.05,
    spendMul: 1,
    startStress: 4,
    startHappiness: -3,
    startSkills: 0,
  },
  {
    id: 'optimistic',
    name: t('Optimistic'),
    blurb: t('You keep a little daylight even when the week is counterfeit.'),
    stressMul: 0.9,
    study: 0,
    socialMul: 1.08,
    spendMul: 1,
    startStress: -3,
    startHappiness: 8,
    startSkills: 0,
  },
  {
    id: 'cynical',
    name: t('Cynical'),
    blurb: t('You see the brochure and the invoice at the same time.'),
    stressMul: 0.94,
    study: 1,
    socialMul: 0.86,
    spendMul: 0.96,
    startStress: 2,
    startHappiness: -2,
    startSkills: 1,
  },
  {
    id: 'caretaker',
    name: t('Caretaker'),
    blurb: t('You notice who is not okay. It costs you, and it matters.'),
    stressMul: 1.1,
    study: -1,
    socialMul: 1.12,
    spendMul: 1.04,
    startStress: 3,
    startHappiness: 2,
    startSkills: 0,
  },
  // Final project: two new core personality traits.
  {
    id: 'introverted',
    name: t('Introverted'),
    blurb: t('You recharge alone. A loud room costs you more than it costs most people.'),
    stressMul: 1,
    study: 1,
    socialMul: 0.9,
    spendMul: 0.95,
    startStress: 0,
    startHappiness: 0,
    startSkills: 1,
  },
  {
    id: 'disciplined',
    name: t('Disciplined'),
    blurb: t('You keep the routine when motivation leaves the building.'),
    stressMul: 0.95,
    study: 2,
    socialMul: 1,
    spendMul: 0.9,
    startStress: 0,
    startHappiness: 0,
    startSkills: 1,
  },
];

/**
 * The four core personality traits. Every randomized character gets exactly one, in
 * trait slot 1. Ambitious and Impulsive existed at the starting commit and keep their values.
 */
export const CORE_TRAITS = ['introverted', 'ambitious', 'impulsive', 'disciplined'] as const satisfies readonly TraitId[];

export type CoreTraitId = (typeof CORE_TRAITS)[number];

export function isCoreTrait(id: TraitId): id is CoreTraitId {
  return (CORE_TRAITS as readonly TraitId[]).includes(id);
}

/** The 13 existing traits that fill slots 2–3. */
export const SECONDARY_TRAITS: TraitId[] = [];

/** The character's core trait: the first core trait among its traits (saves may have none). */
export function coreTraitOf(traitIds: readonly TraitId[]): CoreTraitId | null {
  return (traitIds.find((id) => isCoreTrait(id)) as CoreTraitId | undefined) ?? null;
}

const BY_ID = new Map(TRAITS.map((trait) => [trait.id, trait]));
for (const trait of TRAITS) if (!isCoreTrait(trait.id)) SECONDARY_TRAITS.push(trait.id);

export function traitById(id: TraitId): TraitDef {
  const trait = BY_ID.get(id);
  if (!trait) throw new Error(`Unknown trait ${id}`);
  return trait;
}

export function traitList(ids: readonly TraitId[]): TraitDef[] {
  return ids.map((id) => traitById(id));
}

export function hasTrait(state: GameState, id: TraitId): boolean {
  return state.character.traitIds.includes(id);
}

/** 1 if the character has the trait, else 0 — used in the planned probability formulas. */
export function traitFlag(state: GameState, id: TraitId): number {
  return hasTrait(state, id) ? 1 : 0;
}

export function stressMultiplier(ids: readonly TraitId[]): number {
  return traitList(ids).reduce((acc, trait) => acc * trait.stressMul, 1);
}

export function socialMultiplier(ids: readonly TraitId[]): number {
  return traitList(ids).reduce((acc, trait) => acc * trait.socialMul, 1);
}

export function spendMultiplier(ids: readonly TraitId[]): number {
  return traitList(ids).reduce((acc, trait) => acc * trait.spendMul, 1);
}
