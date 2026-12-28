import type { Outcome } from '../events/types';
import type { Rng } from '../rng';
import type { GameState } from '../types';
import { careerChain, careerLead, careerOpen, careerScreen } from './careerChain';
import { canStart, registerChains, type ChainStep } from './chains';
import { allnighter, club, friendship, LIFE_CHAINS, overspend, research, slump } from './lifeChains';
import { romance, romanceChain, romanceOpen } from './romanceChain';
import { inSession } from './state';

registerChains([careerChain, romanceChain, ...LIFE_CHAINS]);

interface Trigger {
  event: string;
  /** Choices that fire this trigger; absent means any choice. */
  choices?: string[];
  chance: number;
  when?: (state: GameState, outcome: Outcome) => boolean;
  start: (state: GameState, rng: Rng, outcome: Outcome, choice: string) => ChainStep | null;
}

const career = (s: GameState) => careerOpen(s);

/** Choices in existing events that can set off a chain. */
export const TRIGGERS: Trigger[] = [
  { event: 'career-fair', choices: ['circuit', 'one'], chance: 0.85, when: career, start: (s, rng, _o, c) => careerLead(s, rng, c === 'one' ? 'contact' : 'apply', { impression: c === 'one' ? 0.1 : 0.04 }) },
  { event: 'entry-level', choices: ['apply'], chance: 0.5, when: career, start: (s, rng) => careerScreen(s, rng) },
  { event: 'ai-market', choices: ['spray'], chance: 0.4, when: career, start: (s, rng) => careerLead(s, rng, 'resume') },
  { event: 'daily-career', choices: ['apply'], chance: 0.8, when: (s, o) => career(s) && Boolean(o.interviews), start: (s, rng) => careerScreen(s, rng) },
  { event: 'daily-career', choices: ['network'], chance: 0.5, when: (s, o) => career(s) && (o.effects?.network ?? 0) > 0, start: (s, rng) => careerLead(s, rng, 'contact', { impression: 0.05 }) },

  { event: 'daily-late', choices: ['skip', 'notes'], chance: 0.45, when: (s, o) => inSession(s) && (o.effects?.termScore ?? 0) <= 0, start: () => slump.go('quiz', {}, 0) },
  { event: 'lecture-nod', choices: ['leave'], chance: 0.6, start: () => slump.go('quiz', {}, 0) },

  { event: 'daily-exam', choices: ['cram'], chance: 0.5, start: () => allnighter.go('exhausted', {}, 0) },
  { event: 'daily-assignment', choices: ['lastminute'], chance: 0.4, start: () => allnighter.go('exhausted', {}, 0) },
  { event: 'daily-grades', choices: ['alone'], chance: 0.35, start: () => allnighter.go('exhausted', {}, 0) },
  { event: 'midterm-wall', choices: ['study'], chance: 0.5, start: () => allnighter.go('exhausted', {}, 0) },

  { event: 'daily-opportunity', choices: ['take'], chance: 0.7, when: (_s, o) => Boolean(o.recommendations), start: () => research.go('lab', {}, 2) },
  { event: 'office-hours', choices: ['rec', 'honest'], chance: 0.7, start: () => research.go('lab', {}, 1) },
  { event: 'lecture-nod', choices: ['office'], chance: 0.4, when: (s) => s.termScore >= 70, start: () => research.go('lab', {}, 1) },

  { event: 'daily-meet', chance: 0.6, when: (_s, o) => Boolean(o.daily?.meet), start: (_s, rng, o) => friendship.go('text', {}, rng.int(0, 2), o.daily!.meet) },
  { event: 'meet-someone', choices: ['coffee', 'number'], chance: 0.7, when: (s) => romanceOpen(s, s.world.npcs['cast:interest']), start: () => romance.go('notice', {}, 1, 'cast:interest') },
  { event: 'awkward-date', choices: ['honest', 'walk'], chance: 0.65, when: (s) => s.time.age >= 18 && (s.world.npcs['cast:interest']?.age ?? 0) >= 18, start: () => romance.go('after', { close: 1 }, 1, 'cast:interest') },
  { event: 'conflict', chance: 0.55, when: (s) => s.stage === 'dating' || s.stage === 'serious', start: () => romance.go('friction', {}, 1, 'cast:interest') },
  { event: 'breakup', choices: ['kind', 'friend'], chance: 0.6, when: (s) => s.time.age >= 18, start: () => romance.go('part', {}, 1, 'cast:interest') },

  { event: 'club-fair', choices: ['pizza', 'real'], chance: 0.8, start: () => club.go('meeting', {}, 1) },
  { event: 'daily-club', choices: ['go'], chance: 0.5, when: (s, o) => (o.effects?.happiness ?? 0) > 0 && !s.daily?.marks.includes('club-officer'), start: () => club.go('meeting', {}, 1) },

  { event: 'daily-spend', choices: ['buy', 'resell'], chance: 0.7, when: (s) => s.money < 350, start: () => overspend.go('low') },
  { event: 'daily-trip', choices: ['go'], chance: 0.5, when: (s) => s.money < 300, start: () => overspend.go('low') },
];

/** The chain an existing event's choice sets off, if any. */
export function triggerFor(state: GameState, event: string, choice: string, outcome: Outcome, rng: Rng): ChainStep | undefined {
  if (outcome.daily?.chain) return outcome.daily.chain;
  if (outcome.fatal || outcome.ending || outcome.daily?.next) return undefined;
  for (const trigger of TRIGGERS) {
    if (trigger.event !== event) continue;
    if (trigger.choices && !trigger.choices.includes(choice)) continue;
    if (trigger.when && !trigger.when(state, outcome)) continue;
    if (!rng.chance(trigger.chance)) continue;
    const step = trigger.start(state, rng, outcome, choice);
    if (step && canStart(state, step.chain)) return step;
  }
  // Any large purchase that leaves the account thin can start the overspending chain.
  if ((outcome.effects?.money ?? 0) <= -150 && state.money < 300 && !event.startsWith('daily-') && canStart(state, 'overspend') && rng.chance(0.5)) {
    return overspend.go('low');
  }
  return undefined;
}
