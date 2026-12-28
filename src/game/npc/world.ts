import { clamp, type Rng } from '../rng';
import type { GameState, SlotId } from '../types';
import { institutionOf } from '../world';
import { en, t } from '../../i18n/text';
import { castNpc, generateNpc, INTEREST_LABEL, MAX_CONTACTS, MAX_NPCS, npcFirst } from './generate';
import type { MeetPlace, Npc, NpcMemory, Tie, TieKind, WorldState } from './types';

/** Weeks of no contact before an acquaintance starts to cool off. */
export const COOL_AFTER = 6;
/** Maximum news entries kept. */
const NEWS_CAP = 60;
/** Memories kept per NPC (open promises are never dropped). */
const MEMORY_CAP = 12;

export function emptyWorld(): WorldState {
  return { npcs: {}, ties: [], next: 1, groups: [], weeks: 0, news: [] };
}

/** Creates the world for a new life: the story cast, plus a few people already in their orbit. */
export function createWorld(state: GameState, rng: Rng): WorldState {
  state.world = emptyWorld();
  const usedNames = new Set<string>([state.character.name, ...Object.values(state.cast).map((p) => p.name)]);
  const usedLooks = new Set<string>();
  for (const role of Object.keys(state.cast) as (keyof GameState['cast'])[]) {
    const npc = castNpc(state, role, rng);
    state.world.npcs[npc.id] = npc;
  }
  // The friend's friends and the roommate's circle exist before the player meets them.
  const friend = state.world.npcs['cast:friend']!;
  const roommate = state.world.npcs['cast:roommate']!;
  const circle: Npc[] = [];
  for (let i = 0; i < 3; i += 1) circle.push(addNpc(state, rng, 'mutual', usedNames, usedLooks));
  for (const npc of circle.slice(0, 2)) addTie(state, friend.id, npc.id, 'friend', rng.int(40, 70));
  addTie(state, roommate.id, circle[2]!.id, 'friend', rng.int(30, 60));
  addTie(state, circle[0]!.id, circle[1]!.id, rng.chance(0.3) ? 'rival' : 'friend', rng.int(20, 60));
  for (let i = 0; i < institutionOf(state).population; i += 1) addNpc(state, rng, 'campus', usedNames, usedLooks);
  state.world.rng = rng.state();
  return state.world;
}

function addNpc(state: GameState, rng: Rng, place: MeetPlace, names: Set<string>, looks: Set<string>): Npc {
  const npc = generateNpc(state, rng, place, names, looks);
  state.world.npcs[npc.id] = npc;
  return npc;
}

export function npcs(state: GameState): Npc[] {
  return Object.values(state.world?.npcs ?? {});
}

export function contacts(state: GameState): Npc[] {
  return npcs(state).filter((n) => n.bond.contact && !n.gone).sort((a, b) => b.bond.affection - a.bond.affection);
}

export function tieBetween(state: GameState, a: string, b: string): Tie | undefined {
  return state.world.ties.find((tie) => (tie.a === a && tie.b === b) || (tie.a === b && tie.b === a));
}

export function tiesOf(state: GameState, id: string): Tie[] {
  return state.world.ties.filter((tie) => tie.a === id || tie.b === id);
}

function other(tie: Tie, id: string): string {
  return tie.a === id ? tie.b : tie.a;
}

export function addTie(state: GameState, a: string, b: string, kind: TieKind, strength: number): Tie {
  const existing = tieBetween(state, a, b);
  if (existing) {
    existing.kind = kind;
    existing.strength = strength;
    return existing;
  }
  const tie: Tie = { a, b, kind, strength, since: state.weeksLived };
  state.world.ties.push(tie);
  return tie;
}

export function remember(state: GameState, npc: Npc, kind: NpcMemory['kind'], text: string, open = false): void {
  npc.memories.push({ week: state.weeksLived, kind, text, ...(open ? { open: true } : {}) });
  while (npc.memories.length > MEMORY_CAP) {
    const idx = npc.memories.findIndex((m) => !m.open);
    if (idx < 0) break;
    npc.memories.splice(idx, 1);
  }
}

function news(state: GameState, kind: string, a: string, b: string | undefined, text: string): void {
  state.world.news.push({ week: state.weeksLived, kind, a, ...(b ? { b } : {}), text });
  if (state.world.news.length > NEWS_CAP) state.world.news.splice(0, state.world.news.length - NEWS_CAP);
}

/** Story cast stays in sync with its NPC record: the cast is the source of truth for affection and trust. */
export function syncCast(state: GameState): void {
  if (!state.world) return;
  for (const role of Object.keys(state.cast) as (keyof GameState['cast'])[]) {
    const person = state.cast[role];
    const npc = state.world.npcs[`cast:${role}`];
    if (!npc) continue;
    npc.bond.affection = person.affection;
    npc.bond.trust = person.trust;
    if (person.known && !npc.bond.contact) {
      npc.bond.contact = true;
      npc.bond.phone = true;
      npc.metWeek = state.weeksLived;
    }
    if (role === 'friend' && person.status === 'ended') npc.bond.contact = true;
  }
}

/** Copies an NPC bond back onto the cast after phone or world events change it. */
export function pushBond(state: GameState, npc: Npc): void {
  if (!npc.cast) return;
  const person = state.cast[npc.cast];
  if (npc.cast === 'friend' && person.status === 'ended') return;
  person.affection = clamp(npc.bond.affection, -100, 100);
  person.trust = clamp(npc.bond.trust, -100, 100);
  if (npc.bond.contact) person.known = true;
}

export function changeBond(state: GameState, npc: Npc, affection: number, trust = 0, opts?: { cast?: boolean }): void {
  npc.bond.affection = clamp(npc.bond.affection + affection, -100, 100);
  npc.bond.trust = clamp(npc.bond.trust + trust, -100, 100);
  // Story-cast relationships are driven by story events and planned hangouts. Passive phone and
  // world ticks must not rewrite them, or classic pacing and existing story paths would change.
  if (!npc.cast || opts?.cast) pushBond(state, npc);
}

/**
 * Meets someone new in a place. Returns null when the population or contact caps are reached,
 * or when nobody new is around. `introduce` makes them a phone contact right away.
 */
export function meetSomeone(state: GameState, rng: Rng, place: MeetPlace, introduce: boolean): Npc | null {
  const all = npcs(state);
  if (all.length >= MAX_NPCS) return null;
  if (introduce && contacts(state).length >= MAX_CONTACTS) return null;
  // Someone already generated but not met may be introduced by a mutual friend.
  const unmet = all.filter((n) => !n.bond.contact && !n.gone && !n.cast);
  let npc: Npc;
  if (place === 'mutual' && unmet.length && rng.chance(0.7)) {
    npc = rng.pick(unmet);
  } else {
    const names = new Set<string>([state.character.name, ...all.map((n) => n.name)]);
    const looks = new Set<string>();
    npc = addNpc(state, rng, place, names, looks);
  }
  if (introduce) becomeContact(state, npc, rng);
  return npc;
}

export function becomeContact(state: GameState, npc: Npc, rng: Rng): void {
  if (npc.bond.contact) return;
  npc.bond.contact = true;
  npc.bond.phone = true;
  npc.metWeek = state.weeksLived;
  npc.bond.lastContact = state.weeksLived;
  remember(state, npc, 'met', t`You met ${npcFirst(npc)} ${placeText(npc.metAt)}.`);
  // New contacts plug into the graph through people they already know or the player's circle.
  const known = contacts(state).filter((c) => c.id !== npc.id);
  if (known.length && rng.chance(0.6)) {
    const via = rng.pick(known);
    if (!tieBetween(state, npc.id, via.id)) addTie(state, npc.id, via.id, 'friend', rng.int(20, 50));
  }
  if (npc.cast) state.cast[npc.cast].known = true;
}

function placeText(place: MeetPlace): string {
  const map: Record<MeetPlace, string> = {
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
  return map[place];
}

/** Whether an NPC can be seen in a slot this week. Deterministic from seed, week and routine. */
export function npcFree(state: GameState, npc: Npc, slot: SlotId, inSession: boolean): boolean {
  if (npc.gone) return false;
  if (npc.cast === 'mentor' && (slot.startsWith('sat') || slot.startsWith('sun') || !inSession)) return false;
  if (!inSession && npc.cast === 'roommate' && state.housing.kind !== 'apartment') return false;
  if (npc.routine.job && (slot === 'tue' || slot === 'sat-day') && hash(state.seed, state.weeksLived, npc.id) % 2 === 0) return false;
  if (!npc.routine.free.includes(slot)) return false;
  // Occasional personal plans.
  return hash(state.seed, state.weeksLived, npc.id, slot) % 100 >= 15;
}

function hash(...parts: (number | string)[]): number {
  let n = 2166136261;
  for (const part of parts) {
    const text = String(part);
    for (let i = 0; i < text.length; i += 1) n = Math.imul(n ^ text.charCodeAt(i), 16777619) >>> 0;
    n = Math.imul(n ^ 0x2f, 16777619) >>> 0;
  }
  return n >>> 0;
}

/**
 * Advances the social world by `weeks`. Tiered: contacts and their friends are simulated every
 * week; distant acquaintances only drift. Uses the caller's RNG (the weekly stream), and never
 * changes the player's stats, so classic pacing and story outcomes are untouched.
 */
export function simulateWorld(state: GameState, weeks: number, rng: Rng, inSession: boolean): void {
  syncCast(state);
  for (let w = 0; w < weeks; w += 1) {
    state.world.weeks += 1;
    stepWeek(state, rng, inSession);
  }
  syncCast(state);
}

function stepWeek(state: GameState, rng: Rng, inSession: boolean): void {
  const all = npcs(state);
  // Tier 1: people the player knows. Mood drifts, interest follows attention, distance cools.
  for (const npc of all) {
    if (npc.gone) continue;
    npc.mood = clamp(Math.round(npc.mood * 0.8 + rng.int(-6, 6)), -50, 50) || 0;
    if (!npc.bond.contact) continue;
    npc.away += 1;
    const neglected = npc.away > COOL_AFTER && npc.bond.affection > 10;
    if (neglected && !npc.cast) {
      npc.bond.affection = clamp(npc.bond.affection - 0.5, -100, 100);
      npc.interest = clamp(npc.interest - 1, 0, 100);
    } else {
      const pull = (npc.personality.sociability - 50) / 100;
      npc.interest = clamp(npc.interest + pull + (npc.bond.affection - npc.interest) * 0.05, 0, 100);
    }
    // Seniors the player knows graduate at the end of year 4? They leave after the last spring if older.
    if (!inSession && npc.year >= 4 && state.time.year >= 4 && state.time.term === 'summer') npc.gone = true;
  }

  // Tier 2: relationships among people connected to the player change a little each week.
  const social = state.world.ties.filter((tie) => {
    const a = state.world.npcs[tie.a];
    const b = state.world.npcs[tie.b];
    return a && b && !a.gone && !b.gone && (a.bond.contact || b.bond.contact || rng.chance(0.15));
  });
  for (const tie of social) {
    const a = state.world.npcs[tie.a]!;
    const b = state.world.npcs[tie.b]!;
    const clash = Math.abs(a.personality.competitiveness - 50) + Math.abs(b.personality.competitiveness - 50);
    const drift = rng.int(-3, 4) + (tie.kind === 'rival' ? -1 : 1) - (clash > 80 ? 1 : 0);
    tie.strength = clamp(tie.strength + drift, -100, 100);
    evolveTie(state, tie, a, b, rng);
  }

  // New friendships form between contacts' friends who share interests (bounded).
  if (state.world.ties.length < 400 && rng.chance(0.35)) formTie(state, rng);

  // People graduate and leave; their absence is noticed.
  if (!inSession && state.time.term === 'summer') {
    for (const npc of all) {
      if (!npc.gone && npc.year > 4) npc.gone = true;
    }
  }
  for (const npc of all) {
    if (!npc.gone && !npc.cast && npc.year >= 4 && state.time.year >= 4 && state.time.week >= 15 && state.time.term === 'spring') {
      npc.gone = true;
      if (npc.bond.contact) news(state, 'left', npc.id, undefined, t`${npcFirst(npc)} graduated.`);
    }
    if (!npc.cast && npc.year < 4 && state.time.term === 'fall' && state.time.week === 1 && state.time.year > 1) npc.year += 0; // years advance with the calendar below
  }
  // College years advance each fall.
  if (state.time.term === 'fall' && state.time.week === 1 && state.world.weeks > 1) {
    for (const npc of all) if (!npc.cast && !npc.gone) {
      npc.year = Math.min(5, npc.year + 1);
      npc.age += 1;
      if (npc.year > 4) npc.gone = true;
    }
  }
}

function evolveTie(state: GameState, tie: Tie, a: Npc, b: Npc, rng: Rng): void {
  if (tie.kind === 'friend' && tie.strength > 70 && rng.chance(0.08)) {
    tie.kind = 'close';
    if (a.bond.contact || b.bond.contact) news(state, 'close', a.id, b.id, t`${npcFirst(a)} and ${npcFirst(b)} have become close.`);
  } else if ((tie.kind === 'friend' || tie.kind === 'close') && tie.strength > 55 && a.age >= 18 && b.age >= 18 && !dating(state, a.id) && !dating(state, b.id)
    && a.personality.confidence > 40 && rng.chance(0.04)) {
    tie.kind = 'dating';
    news(state, 'dating', a.id, b.id, t`${npcFirst(a)} and ${npcFirst(b)} are seeing each other.`);
  } else if (tie.kind === 'dating' && (tie.strength < 25 || rng.chance(0.03 + (a.personality.impulsiveness + b.personality.impulsiveness) / 4000))) {
    tie.kind = 'ex';
    tie.strength = Math.min(tie.strength, 10);
    news(state, 'breakup', a.id, b.id, t`${npcFirst(a)} and ${npcFirst(b)} broke up.`);
  } else if ((tie.kind === 'friend' || tie.kind === 'close') && tie.strength < -20) {
    tie.kind = 'rival';
    if (a.bond.contact || b.bond.contact) news(state, 'rival', a.id, b.id, t`${npcFirst(a)} and ${npcFirst(b)} are not on speaking terms.`);
  } else if (tie.kind === 'rival' && tie.strength > 30) {
    tie.kind = 'friend';
    news(state, 'reconcile', a.id, b.id, t`${npcFirst(a)} and ${npcFirst(b)} made up.`);
  } else if (tie.kind === 'ex' && tie.strength > 45 && rng.chance(0.05)) {
    tie.kind = 'dating';
    news(state, 'dating', a.id, b.id, t`${npcFirst(a)} and ${npcFirst(b)} got back together.`);
  }
}

function dating(state: GameState, id: string): boolean {
  return tiesOf(state, id).some((tie) => tie.kind === 'dating');
}

function formTie(state: GameState, rng: Rng): void {
  const pool = npcs(state).filter((n) => !n.gone);
  if (pool.length < 2) return;
  const a = rng.pick(pool);
  const candidates = pool.filter((b) => b.id !== a.id && !tieBetween(state, a.id, b.id) && b.interests.some((i) => a.interests.includes(i)));
  if (!candidates.length) return;
  const b = rng.pick(candidates);
  const kind: TieKind = a.personality.competitiveness > 75 && b.personality.competitiveness > 75 ? 'rival' : 'friend';
  addTie(state, a.id, b.id, kind, kind === 'rival' ? -30 : rng.int(15, 40));
}

/** Learns one unknown fact about an NPC (conversations reveal things gradually). */
export function revealFact(state: GameState, npc: Npc, rng: Rng): void {
  const hidden = npc.facts.filter((f) => f.knownAt === null && f.kind !== 'secret');
  const secret = npc.facts.find((f) => f.kind === 'secret' && f.knownAt === null);
  if (secret && npc.bond.trust > 45 && rng.chance(0.35)) {
    secret.knownAt = state.weeksLived;
    return;
  }
  if (hidden.length) rng.pick(hidden).knownAt = state.weeksLived;
}

export function knownFacts(npc: Npc) {
  return npc.facts.filter((f) => f.knownAt !== null);
}

export function sharedInterest(state: GameState, npc: Npc): string | null {
  // The player's interests come from hobbies and clubs; a simple proxy is the chosen club.
  const club = state.clubs[0];
  if (!club) return null;
  const clubText = en(club).toLowerCase();
  const hit = npc.interests.find((i) => clubText.includes(i === 'sports' ? 'volleyball' : i === 'film' ? 'film' : i));
  return hit ? INTEREST_LABEL[hit] : null;
}

export { other };
