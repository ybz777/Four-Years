import { t } from '../i18n/text';
import type { Category, GameState, MajorId } from './types';

export type HonorId = 'cum-laude' | 'magna-cum-laude' | 'summa-cum-laude';

export interface HonorRule {
  id: HonorId;
  name: string;
  /** Minimum final cumulative GPA. */
  minGpa: number;
}

export type DegreeId = 'ba' | 'bs' | 'bfa' | 'bba';

/**
 * Everything that defines a university. Calder is the only institution shipped; a future
 * update adds another entry to INSTITUTIONS and points a life at it with `state.institution`.
 */
export interface Institution {
  id: string;
  name: string;
  short: string;
  motto: string;
  town: string;
  founded: number;
  /** 0–1 standing of the school. */
  reputation: number;
  atmosphere: string;
  culture: string;
  costs: { tuition: number; fees: number; dorm: number; meal: number; aidScale: number };
  academics: {
    /** Added to every term's starting score. Negative is harder. */
    difficulty: number;
    creditsPerTerm: number;
    graduationCredits: number;
    graduationGpa: number;
    /** Ordered from highest to lowest. */
    honors: HonorRule[];
    /** A disciplinary record or conduct warning withholds honors. */
    honorsNeedGoodStanding: boolean;
  };
  /** Majors offered and the degree each one confers. */
  degrees: Partial<Record<MajorId, DegreeId>>;
  /** Multipliers on story-event weights by category. */
  opportunities: Partial<Record<Category, number>>;
  /** Event ids that belong only to this institution, and ids it never shows. */
  events: { exclusive: string[]; excluded: string[] };
  /** Extra students generated at the start of a life, beyond the core circle. */
  population: number;
  diploma: {
    president: string;
    registrar: string;
    color: string;
    accent: string;
    /** Calendar year of the first freshman fall. */
    firstYear: number;
  };
}

export const DEGREES: Record<DegreeId, string> = {
  ba: t('Bachelor of Arts'),
  bs: t('Bachelor of Science'),
  bfa: t('Bachelor of Fine Arts'),
  bba: t('Bachelor of Business Administration'),
};

export const CALDER: Institution = {
  id: 'calder',
  name: t('Calder University'),
  short: t('Calder'),
  motto: t('Find your forever.'),
  town: t('Harborbend'),
  founded: 1891,
  reputation: 0.6,
  atmosphere: t('Brick, ivy, and a harbor wind that finds every gap in your coat.'),
  culture: t('Earnest, overcommitted, and quietly competitive about how little anyone slept.'),
  costs: { tuition: 27600, fees: 2140, dorm: 9600, meal: 5400, aidScale: 1 },
  academics: {
    difficulty: 0,
    creditsPerTerm: 15,
    graduationCredits: 105,
    graduationGpa: 2,
    // Calder's Latin honors policy. See docs/GRADUATION.md.
    honors: [
      { id: 'summa-cum-laude', name: t('Summa Cum Laude'), minGpa: 3.8 },
      { id: 'magna-cum-laude', name: t('Magna Cum Laude'), minGpa: 3.6 },
      { id: 'cum-laude', name: t('Cum Laude'), minGpa: 3.4 },
    ],
    honorsNeedGoodStanding: true,
  },
  degrees: {
    cs: 'bs',
    engineering: 'bs',
    business: 'bba',
    psychology: 'ba',
    biology: 'bs',
    communications: 'ba',
    art: 'bfa',
    economics: 'bs',
    history: 'ba',
    'political-science': 'ba',
    undeclared: 'ba',
  },
  opportunities: {},
  events: { exclusive: [], excluded: [] },
  population: 0,
  diploma: { president: 'Eleanor M. Whitcomb', registrar: 'Daniel R. Okafor', color: '#1f3a5f', accent: '#a8812f', firstYear: 2026 },
};

export const INSTITUTIONS: Record<string, Institution> = { calder: CALDER };

/** The default institution. */
export const UNI = CALDER;

export function institutionOf(state: Pick<GameState, 'institution'>): Institution {
  return (state.institution && INSTITUTIONS[state.institution]) || CALDER;
}

export function degreeFor(inst: Institution, major: MajorId): string {
  return DEGREES[inst.degrees[major] ?? 'ba'];
}

/** Latin honors for a final cumulative GPA, or null. */
export function honorsFor(inst: Institution, gpa: number | null, graduated: boolean, goodStanding = true): HonorRule | null {
  if (!graduated || gpa === null) return null;
  if (inst.academics.honorsNeedGoodStanding && !goodStanding) return null;
  return inst.academics.honors.find((rule) => gpa >= rule.minGpa) ?? null;
}

/** Whether an event may appear at this institution. */
export function offersEvent(inst: Institution, eventId: string): boolean {
  if (inst.events.excluded.includes(eventId)) return false;
  for (const other of Object.values(INSTITUTIONS)) {
    if (other.id !== inst.id && other.events.exclusive.includes(eventId)) return false;
  }
  return true;
}
