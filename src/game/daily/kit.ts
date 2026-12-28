import type { Choice, EventContext, Outcome } from '../events/types';
import { majorById } from '../majors';
import { npcFirst } from '../npc/generate';
import type { Npc } from '../npc/types';
import { clamp, type Rng } from '../rng';
import type { Category, Effect, GameState, LocationId } from '../types';
import type { DailyAction, DailyEvent } from './state';

type Meta = { wild?: boolean; serious?: boolean; detail?: string; disabled?: Choice['disabled'] };

export function opt(id: string, label: string, resolve: Outcome | ((ctx: EventContext) => Outcome), meta: Meta = {}): Choice {
  return { id, label, ...meta, resolve: typeof resolve === 'function' ? resolve : () => resolve };
}

/** Daily choices come often, so slow-moving stats grow in smaller steps than in story events. */
const SLOW: Partial<Record<keyof Effect, number>> = { skills: 0.35, social: 0.5, network: 0.5, reputation: 0.6 };

export function out(text: string, effects: Effect, daily: DailyAction = {}, extra: Partial<Outcome> = {}): Outcome {
  const scaled: Effect = {};
  for (const [key, value] of Object.entries(effects) as [keyof Effect, number][]) scaled[key] = value * (SLOW[key] ?? 1);
  return { text, effects: scaled, daily, ...extra };
}

export function scene(
  id: string,
  title: string,
  categories: Category[],
  location: LocationId | ((s: GameState) => LocationId),
  body: Omit<DailyEvent, 'id' | 'title' | 'categories' | 'location' | 'weight'>,
): DailyEvent {
  return { id: `daily-${id}`, title, weight: 0, categories, location, ...body };
}

export function says(npc: Npc, line: string) {
  return { name: npcFirst(npc), line, portrait: npc.portrait };
}

const INTRO_COURSES = ['psychology', 'history', 'economics', 'biology'] as const;
export const course = (s: GameState) => majorById(s.character.majorId === 'undeclared' ? INTRO_COURSES[s.seed % INTRO_COURSES.length]! : s.character.majorId).name;
export const exams = (s: GameState) => s.time.focus === 'midterm' || s.time.focus === 'finals';

/** How well a social move lands with this person. */
export function warmth(npc: Npc): number {
  const p = npc.personality;
  return clamp(0.5 + npc.bond.affection / 160 + npc.mood / 120 + (p.empathy - 50) / 250 + (p.sociability - 50) / 300, 0.1, 0.92);
}

export function grade(s: GameState, rng: Rng, bonus: number): number {
  const tired = s.stats.energy < 25 ? -8 : 0;
  const panic = s.stats.stress > 80 ? -6 : 0;
  return Math.round(clamp(s.termScore + bonus + tired + panic + rng.int(-10, 10), 18, 100));
}
