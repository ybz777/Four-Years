import { t } from '../../i18n/text';
import { majorById } from '../majors';
import { clamp, weightedPick, type Rng } from '../rng';
import { hasTrait } from '../traits';
import type { GameState, MajorId, TraitId } from '../types';

export interface Employer {
  id: string;
  name: string;
  /** What kind of employer this is, as a short phrase. */
  kind: string;
  majors: MajorId[];
  /** Traits that make this employer appealing. */
  draws: TraitId[];
  /** How selective they are, 0–1. */
  selective: number;
  /** What they weigh most. */
  values: 'gpa' | 'skills' | 'network' | 'experience';
  pitch: string;
  question: string;
}

export const EMPLOYERS: Employer[] = [
  {
    id: 'tech', name: t('Northline Systems'), kind: t('a technology company'),
    majors: ['cs', 'engineering', 'economics'], draws: ['ambitious', 'bookish', 'competitive'], selective: 0.6, values: 'skills',
    pitch: t('Northline Systems has a booth with a robot that waves at everyone and a recruiter who waves at nobody.'),
    question: t('Walk me through something you built that broke.'),
  },
  {
    id: 'finance', name: t('Brass & Harbor'), kind: t('a financial services firm'),
    majors: ['economics', 'business', 'cs'], draws: ['competitive', 'disciplined', 'ambitious'], selective: 0.7, values: 'gpa',
    pitch: t('Brass & Harbor has brought espresso and suits that cost more than your semester.'),
    question: t('Tell me about a number you did not trust.'),
  },
  {
    id: 'insurance', name: t('Harrow Mutual'), kind: t('an insurance company'),
    majors: ['economics', 'business', 'psychology', 'communications'], draws: ['disciplined', 'frugal', 'caretaker'], selective: 0.35, values: 'gpa',
    pitch: t('Harrow Mutual is handing out branded umbrellas and talking about risk with genuine affection.'),
    question: t('How do you handle a customer who is having the worst day of their year?'),
  },
  {
    id: 'consulting', name: t('Vellum & Co.'), kind: t('a consulting firm'),
    majors: ['business', 'economics', 'political-science', 'engineering', 'history'], draws: ['charming', 'ambitious', 'competitive'], selective: 0.65, values: 'network',
    pitch: t('Vellum & Co. is offering free case-interview practice and judging you during it.'),
    question: t('Estimate how many cups of coffee this campus drinks in a week.'),
  },
  {
    id: 'startup', name: t('Second Shift Labs'), kind: t('a local startup'),
    majors: ['cs', 'art', 'communications', 'business', 'undeclared'], draws: ['impulsive', 'optimistic', 'night-owl'], selective: 0.3, values: 'skills',
    pitch: t('Second Shift Labs has a folding table, one founder, and a pitch that changes every time you hear it.'),
    question: t('We have no process. What would you do on your first day?'),
  },
  {
    id: 'government', name: t('Harborbend City Office'), kind: t('a government employer'),
    majors: ['political-science', 'history', 'psychology', 'economics', 'communications'], draws: ['caretaker', 'disciplined', 'resilient'], selective: 0.4, values: 'experience',
    pitch: t('The Harborbend City Office has a laminated sign and a recruiter who actually answers questions.'),
    question: t('Why public service, and why here?'),
  },
  {
    id: 'health', name: t('Kindred Health'), kind: t('a healthcare organization'),
    majors: ['biology', 'psychology'], draws: ['caretaker', 'resilient', 'bookish'], selective: 0.5, values: 'experience',
    pitch: t('Kindred Health is recruiting next to a bowl of stress balls shaped like hearts.'),
    question: t('Tell me about a time you stayed calm for someone else.'),
  },
  {
    id: 'media', name: t('Paperroute Media'), kind: t('a media studio'),
    majors: ['communications', 'art', 'history', 'undeclared'], draws: ['charming', 'introverted', 'blunt'], selective: 0.45, values: 'skills',
    pitch: t('Paperroute Media has the best-looking booth and the shortest line of anyone who knows what they do.'),
    question: t('Pitch me one idea in thirty seconds.'),
  },
];

export function employerById(id: string): Employer {
  return EMPLOYERS.find((e) => e.id === id) ?? EMPLOYERS[0]!;
}

/** How relevant this employer is to the player. */
export function relevance(state: GameState, e: Employer): number {
  let score = e.majors.includes(state.character.majorId) ? 3 : 0.5;
  for (const trait of e.draws) if (hasTrait(state, trait)) score += 0.6;
  if (e.values === 'skills') score += state.stats.skills / 60 + Math.min(state.projects, 3) * 0.3;
  if (e.values === 'network') score += state.stats.network / 60;
  if (e.values === 'experience') score += Math.min(state.jobsHeld.length + state.internships.length, 4) * 0.4;
  if (e.values === 'gpa') score += Math.max(0, (state.gpa ?? 3) - 3) * 1.5;
  if (state.internships.some((i) => i.org === e.name)) score += 1;
  return score;
}

export function pickEmployer(state: GameState, rng: Rng, avoid: string[] = []): Employer {
  const pool = EMPLOYERS.filter((e) => !avoid.includes(e.id));
  return weightedPick(pool.length ? pool : EMPLOYERS, (e) => relevance(state, e), rng);
}

export function roleFor(state: GameState, e: Employer): string {
  const roles = majorById(state.character.majorId).roles;
  const index = EMPLOYERS.indexOf(e);
  return roles[(state.seed + index) % roles.length] ?? t('Associate');
}

/** The player's standing with an employer, roughly 0–1. */
export function candidacy(state: GameState, e: Employer): number {
  const gpa = state.gpa ?? 3;
  let score = 0.12;
  score += (gpa - 3) * (e.values === 'gpa' ? 0.25 : 0.14);
  score += e.majors.includes(state.character.majorId) ? 0.1 : 0;
  score += (state.stats.skills / 100) * (e.values === 'skills' ? 0.25 : 0.14);
  score += (state.stats.network / 100) * (e.values === 'network' ? 0.25 : 0.12);
  const experience = Math.min(state.internships.length, 2) * 0.05 + Math.min(state.jobsHeld.length, 3) * 0.02 + Math.min(state.projects, 4) * 0.015;
  score += experience * (e.values === 'experience' ? 1.5 : 1);
  score += Math.min(state.recommendations, 2) * 0.03;
  score += clamp((state.stats.reputation - 35) / 500, -0.06, 0.06);
  if (hasTrait(state, 'charming')) score += 0.06;
  if (hasTrait(state, 'anxious')) score -= 0.04;
  if (hasTrait(state, 'introverted')) score -= 0.03;
  if (hasTrait(state, 'blunt')) score += e.id === 'startup' || e.id === 'media' ? 0.05 : -0.03;
  if (state.record) score -= 0.15;
  score -= (e.selective - 0.5) * 0.3;
  return clamp(score, 0.05, 0.75);
}
