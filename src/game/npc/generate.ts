import { LOOKS, portraitFor } from '../../art/looks';
import { MAJORS } from '../majors';
import { firstName } from '../names';
import { clamp, type Rng } from '../rng';
import type { GameState, MajorId, SlotId } from '../types';
import { t } from '../../i18n/text';
import type { Dim, Fact, Goal, Interest, MeetPlace, Npc, Personality, Routine, Voice } from './types';

export const DIMS: Dim[] = ['introversion', 'confidence', 'ambition', 'impulsiveness', 'sociability', 'humor', 'competitiveness', 'empathy', 'reliability', 'risk'];
export const INTERESTS: Interest[] = ['music', 'games', 'sports', 'film', 'books', 'cooking', 'climbing', 'art', 'debate', 'volunteering', 'startups', 'anime', 'running', 'photography'];
const GOALS: Goal[] = ['grades', 'money', 'career', 'social', 'love', 'art', 'grad-school', 'fun'];
const SLOTS: SlotId[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat-day', 'sat-night', 'sun-day', 'sun-night'];

export const INTEREST_LABEL: Record<Interest, string> = {
  music: t('music'),
  games: t('video games'),
  sports: t('sports'),
  film: t('films'),
  books: t('books'),
  cooking: t('cooking'),
  climbing: t('climbing'),
  art: t('art'),
  debate: t('debate'),
  volunteering: t('volunteering'),
  startups: t('startups'),
  anime: t('anime'),
  running: t('running'),
  photography: t('photography'),
};

export const GOAL_LABEL: Record<Goal, string> = {
  grades: t('top grades'),
  money: t('not being broke'),
  career: t('a real job after graduation'),
  social: t('knowing everyone'),
  love: t('finding someone'),
  art: t('making things'),
  'grad-school': t('grad school'),
  fun: t('a good time'),
};

export const PLACE_LABEL: Record<MeetPlace, string> = {
  class: t('in class'),
  dorm: t('in the dorm'),
  club: t('at a club'),
  party: t('at a party'),
  work: t('at work'),
  mutual: t('through a friend'),
  career: t('at a career event'),
  campus: t('around campus'),
  cast: t('early on'),
};

const HOMETOWNS = [t('a small town upstate'), t('the other side of the country'), t('a suburb two hours away'), t('Harborbend itself'), t('another country'), t('a city by the coast')];

/** Hard caps: the population is open-ended over time but never unbounded. */
export const MAX_NPCS = 90;
export const MAX_CONTACTS = 40;

function rollPersonality(rng: Rng): Personality {
  const out = {} as Personality;
  for (const dim of DIMS) out[dim] = clamp(Math.round(rng.range(20, 80) + rng.range(-15, 15)), 5, 98);
  // Sociability and introversion are mostly opposites.
  out.sociability = clamp(Math.round((out.sociability + (100 - out.introversion)) / 2), 5, 98);
  return out;
}

export function voiceOf(p: Personality, staff = false): Voice {
  if (staff) return 'formal';
  if (p.humor > 72 && p.impulsiveness > 55) return 'goofy';
  if (p.confidence < 35 && p.introversion > 55) return 'anxious';
  if (p.ambition > 70 && p.reliability > 60) return 'formal';
  if (p.sociability > 68 && p.confidence > 55) return 'upbeat';
  if (p.empathy > 68) return 'warm';
  if (p.introversion > 62 && p.humor > 45) return 'dry';
  if (p.empathy < 35) return 'blunt';
  return p.introversion > 50 ? 'dry' : 'warm';
}

function pickN<T>(rng: Rng, items: readonly T[], n: number): T[] {
  const pool = [...items];
  const out: T[] = [];
  while (out.length < n && pool.length) out.push(pool.splice(rng.int(0, pool.length - 1), 1)[0]!);
  return out;
}

function rollRoutine(rng: Rng, p: Personality, job: boolean): Routine {
  const nightOwl = clamp(Math.round(rng.range(20, 80) + (p.impulsiveness - 50) * 0.3), 0, 100);
  const count = p.sociability > 60 ? 6 : p.introversion > 60 ? 3 : 4;
  return { nightOwl, free: pickN(rng, SLOTS, count), job };
}

/** A generated student, not yet met. Identity is fixed at creation. */
export function generateNpc(state: GameState, rng: Rng, place: MeetPlace, usedNames: Set<string>, usedLooks: Set<string>): Npc {
  const look = rng.pick(LOOKS);
  usedLooks.add(look.id);
  let name = `${rng.pick(look.first)} ${rng.pick(look.last)}`;
  for (let i = 0; i < 10 && usedNames.has(name); i += 1) name = `${rng.pick(look.first)} ${rng.pick(look.last)}`;
  if (usedNames.has(name)) name = `${name} ${usedNames.size}`;
  usedNames.add(name);

  const personality = rollPersonality(rng);
  const majors = MAJORS.filter((m) => m.id !== 'undeclared');
  // People met in class often share the player's major.
  const majorId: MajorId = place === 'class' && rng.chance(0.55) ? state.character.majorId : rng.pick(majors).id;
  const playerYear = state.time.year;
  const year = clamp(playerYear + rng.int(-1, 1), 1, 4);
  const age = 17 + year + (rng.chance(0.15) ? 1 : 0);
  const interests = pickN(rng, INTERESTS, rng.int(2, 4));
  const job = personality.ambition > 55 ? rng.chance(0.55) : rng.chance(0.3);
  const budget = Math.round(rng.range(40, 260) * (job ? 1.4 : 1));
  const goals = pickN(rng, GOALS, 2);
  if (personality.ambition > 70 && !goals.includes('career')) goals[1] = 'career';
  const likes = interests.slice(0, 2);
  const dislikes = pickN(rng, INTERESTS.filter((i) => !interests.includes(i)), 1 + (rng.chance(0.4) ? 1 : 0));
  const secret = rng.chance(0.6) ? rng.pick([t('is on academic probation'), t('is quietly homesick'), t('works two jobs'), t('is thinking about dropping out'), t('has a partner back home'), t('comes from a lot more money than they let on')]) : '';

  const facts: Fact[] = [
    { kind: 'major', value: majorId, knownAt: place === 'class' ? state.weeksLived : null },
    { kind: 'year', value: String(year), knownAt: null },
    { kind: 'interest', value: interests[0]!, knownAt: null },
    { kind: 'goal', value: goals[0]!, knownAt: null },
    { kind: 'job', value: job ? t('has a job') : t('does not work'), knownAt: place === 'work' ? state.weeksLived : null },
    { kind: 'hometown', value: rng.pick(HOMETOWNS), knownAt: null },
  ];
  if (secret) facts.push({ kind: 'secret', value: secret, knownAt: null });

  const id = `n${state.world.next++}`;
  return {
    id,
    name,
    pronouns: look.pronouns,
    age,
    portrait: portraitFor(look),
    majorId,
    year,
    metAt: place,
    metWeek: state.weeksLived,
    personality,
    voice: voiceOf(personality),
    interests,
    goals,
    budget,
    routine: rollRoutine(rng, personality, job),
    likes,
    dislikes,
    facts,
    bond: { affection: 4, trust: 2, contact: false, phone: false, lastContact: state.weeksLived, slights: 0 },
    memories: [],
    mood: rng.int(-10, 15),
    interest: clamp(30 + Math.round((personality.sociability - 50) * 0.4), 10, 70),
    away: 0,
  };
}

/** Story-cast members get NPC records so the phone, graph, and memory treat everyone alike. */
export function castNpc(state: GameState, role: keyof GameState['cast'], rng: Rng): Npc {
  const person = state.cast[role];
  const personality = rollPersonality(rng);
  if (role === 'mentor') {
    personality.reliability = 80;
    personality.ambition = 70;
  }
  if (role === 'network') {
    personality.ambition = clamp(personality.ambition + 20, 0, 98);
    personality.sociability = clamp(personality.sociability + 15, 0, 98);
  }
  const majorId: MajorId = role === 'mentor' ? state.character.majorId : rng.pick(MAJORS.filter((m) => m.id !== 'undeclared')).id;
  const year = role === 'mentor' ? 0 : state.time.year;
  const interests = pickN(rng, INTERESTS, 3);
  return {
    id: `cast:${role}`,
    name: person.name,
    pronouns: person.pronouns,
    age: role === 'mentor' ? rng.int(38, 62) : 17 + year,
    portrait: person.portrait,
    majorId,
    year,
    metAt: 'cast',
    metWeek: 0,
    cast: role,
    personality,
    voice: voiceOf(personality, role === 'mentor'),
    interests,
    goals: pickN(rng, GOALS, 2),
    budget: rng.int(60, 220),
    routine: rollRoutine(rng, personality, role === 'roommate' ? rng.chance(0.4) : false),
    likes: interests.slice(0, 2),
    dislikes: pickN(rng, INTERESTS.filter((i) => !interests.includes(i)), 1),
    facts: [
      { kind: 'major', value: majorId, knownAt: 0 },
      { kind: 'interest', value: interests[0]!, knownAt: null },
      { kind: 'hometown', value: rng.pick(HOMETOWNS), knownAt: null },
    ],
    bond: { affection: person.affection, trust: person.trust, contact: person.known, phone: person.known, lastContact: 0, slights: 0 },
    memories: [],
    mood: 0,
    interest: 50,
    away: 0,
  };
}

export function npcFirst(npc: Npc): string {
  return firstName(npc.name);
}
