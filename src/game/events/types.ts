import type { Rng } from '../rng';
import type {
  Category,
  Effect,
  EndingPayload,
  Focus,
  GameState,
  Job,
  LocationId,
  MajorId,
  PortraitSpec,
  RelChange,
  Stage,
  Term,
  Tone,
  Weather,
} from '../types';

export interface EventContext {
  state: GameState;
  rng: Rng;
}

export interface Outcome {
  text: string;
  effects?: Effect;
  memory?: string;
  tone?: Tone;
  highlight?: boolean;
  flags?: Record<string, string | number | boolean>;
  queue?: string[];
  job?: Job | null;
  rel?: RelChange[];
  fatal?: { reason: string; text: string };
  stage?: Stage;
  pregnant?: boolean;
  child?: boolean;
  clearPregnant?: boolean;
  internship?: { title: string; org: string; paid: boolean };
  projects?: number;
  applications?: number;
  interviews?: number;
  ghosts?: number;
  offers?: number;
  gradIntent?: number;
  recommendations?: number;
  research?: boolean;
  record?: boolean;
  club?: string;
  ties?: number;
  hospitalizations?: number;
  ending?: EndingPayload;
  majorId?: MajorId;
  /**
   * Friendship lifecycle (final project). 'end' ends the friend's friendship;
   * 'restore' reactivates it with affection 10 and trust 0. Only Reconciliation restores.
   */
  friendship?: 'end' | 'restore';
  /** Life pace: how this choice shapes the week and the people in it. */
  daily?: import('../daily/state').DailyAction;
}

export interface Choice {
  id: string;
  label: string;
  detail?: string;
  wild?: boolean;
  serious?: boolean;
  disabled?: (state: GameState) => string | null;
  resolve: (ctx: EventContext) => Outcome;
}

/** A value in a requirement: a literal, or another state path (optionally offset). */
export type RequirementValue = string | number | boolean | null | { ref: string; add?: number };

export type RequirementOp = '==' | '!=' | '<' | '<=' | '>' | '>=';

/**
 * Declarative prerequisite (final project). `path` is a dotted GameState path
 * (e.g. `cast.friend.status`), a registered flag (`flags.<name>`), or a registered
 * derived value (`derived.<name>`). Absent flags compare as `undefined`: `!=` holds,
 * and every ordered comparison fails.
 */
export type Requirement =
  | { path: string; op: RequirementOp; value: RequirementValue }
  | { anyOf: Requirement[] };

export interface GameEvent {
  id: string;
  title: string;
  weight: number;
  once?: boolean;
  categories: Category[];
  focuses?: Focus[];
  years?: number[];
  terms?: Term[];
  /** Final project: the event's prerequisites hold only while `time.age <= maxAge`. */
  maxAge?: number;
  /** Final project: declarative prerequisites, validated by tests against the state schema. */
  requires?: Requirement[];
  /** Final project: event-specific painting under /art/events/. Falls back to the location painting. */
  image?: string;
  when?: (state: GameState) => boolean;
  location: LocationId | ((state: GameState) => LocationId);
  weather?: Weather | ((state: GameState, rng: Rng) => Weather);
  narration: (state: GameState) => string;
  speaker?: (state: GameState) => { name: string; line: string; portrait?: PortraitSpec } | null;
  choices: (state: GameState) => Choice[];
}
