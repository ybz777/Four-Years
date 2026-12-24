import type { CastRole, MajorId, PronounId, SlotId } from '../types';

/** The dimensions that shape an NPC's behavior and voice. Each is 0–100. */
export type Dim =
  | 'introversion'
  | 'confidence'
  | 'ambition'
  | 'impulsiveness'
  | 'sociability'
  | 'humor'
  | 'competitiveness'
  | 'empathy'
  | 'reliability'
  | 'risk';

export type Personality = Record<Dim, number>;

/** What an NPC sounds like. Derived from personality and age; drives message pools. */
export type Voice = 'upbeat' | 'dry' | 'warm' | 'anxious' | 'formal' | 'blunt' | 'goofy';

export type Interest =
  | 'music'
  | 'games'
  | 'sports'
  | 'film'
  | 'books'
  | 'cooking'
  | 'climbing'
  | 'art'
  | 'debate'
  | 'volunteering'
  | 'startups'
  | 'anime'
  | 'running'
  | 'photography';

export type Goal = 'grades' | 'money' | 'career' | 'social' | 'love' | 'art' | 'grad-school' | 'fun';

/** Where the player first met someone. */
export type MeetPlace = 'class' | 'dorm' | 'club' | 'party' | 'work' | 'mutual' | 'career' | 'campus' | 'cast';

export interface Routine {
  /** 0–100: high is a night owl who answers late. */
  nightOwl: number;
  /** Typical free slots; invites and hangouts prefer these. */
  free: SlotId[];
  /** Busy on weekdays because of a job. */
  job: boolean;
}

/** Things the player can learn about an NPC. Hidden until discovered. */
export type FactKind = 'major' | 'year' | 'interest' | 'goal' | 'job' | 'hometown' | 'secret';

export interface Fact {
  kind: FactKind;
  value: string;
  /** Week the player learned it, if known. */
  knownAt: number | null;
}

export type MemoryKind =
  | 'met'
  | 'hangout'
  | 'promise'
  | 'kept'
  | 'broken'
  | 'argument'
  | 'cancelled'
  | 'favor'
  | 'betrayal'
  | 'declined'
  | 'ignored'
  | 'flaked'
  | 'missed-call'
  | 'gift'
  | 'helped';

/** A remembered event. `text` is a language-neutral marked string. */
export interface NpcMemory {
  week: number;
  kind: MemoryKind;
  text: string;
  /** Still open (a promise not yet kept or broken). */
  open?: boolean;
}

/** What the player sees. Hidden state (mood, goals, secrets, reliability) lives beside it. */
export interface PlayerBond {
  /** −100…100. */
  affection: number;
  trust: number;
  /** Player has met them and they are a phone contact. */
  contact: boolean;
  /** Player has the number and can call/text. */
  phone: boolean;
  lastContact: number;
  /** Times the player left a message unanswered or declined. */
  slights: number;
}

export interface Npc {
  id: string;
  name: string;
  pronouns: PronounId;
  age: number;
  portrait: import('../types').PortraitSpec;
  majorId: MajorId;
  /** College year 1–4 (mentors are older staff). */
  year: number;
  metAt: MeetPlace;
  metWeek: number;
  /** Links a story-cast member to its NPC record. */
  cast?: CastRole;
  personality: Personality;
  voice: Voice;
  interests: Interest[];
  goals: Goal[];
  /** Weekly spending money, hidden. */
  budget: number;
  routine: Routine;
  likes: Interest[];
  dislikes: Interest[];
  facts: Fact[];
  bond: PlayerBond;
  memories: NpcMemory[];
  /** Hidden mood, −50…50, drifts. */
  mood: number;
  /** Hidden: how much this NPC wants the player's company, 0–100. */
  interest: number;
  /** Weeks since the player last saw them in person. */
  away: number;
  /** Left campus (graduated, transferred). */
  gone?: boolean;
}

/** Relationship between two NPCs (never the player). */
export type TieKind = 'friend' | 'close' | 'rival' | 'dating' | 'ex' | 'group';

export interface Tie {
  a: string;
  b: string;
  kind: TieKind;
  /** −100…100. */
  strength: number;
  since: number;
}

export interface WorldState {
  npcs: Record<string, Npc>;
  ties: Tie[];
  /** Next generated id. */
  next: number;
  /** Groups (clubs, friend circles) with member ids. */
  groups: { id: string; name: string; members: string[]; kind: 'club' | 'circle' | 'work' }[];
  /** Weeks simulated so far. */
  weeks: number;
  /** The world's random stream. */
  rng?: number;
  /** Recent world events for the social feed, newest last. */
  news: { week: number; kind: string; a: string; b?: string; text: string }[];
}
