/**
 * Searches for a legal choice sequence from a new game to each final-project event and writes
 * tests/fixtures/reachability.json. Run with:  FINDER=1 npx vitest run
 * The search uses a seeded, target-guided policy; the stored fixture is only {seed, choices},
 * which tests/reachability.test.ts replays through the real engine.
 */
import { writeFileSync } from 'node:fs';
import { it } from 'vitest';
import { rollLife } from '../src/game/create';
import { choose, continueGame, currentChoices, startGame } from '../src/game/engine';
import type { Choice, Outcome } from '../src/game/events/types';
import { PROJECT_EVENT_IDS } from '../src/game/events';
import { makeRng, type Rng } from '../src/game/rng';
import type { GameState } from '../src/game/types';

const FATAL = new Set(['pill', 'drive', 'fight', 'unprotected', 'five', 'toward', 'wait', 'down', 'run']);

const neutral: Rng = {
  next: () => 0.5,
  int: (min, max) => Math.floor((min + max) / 2),
  chance: (p) => 0.5 < p,
  pick: (items) => items[Math.floor(items.length * 0.5)]!,
  range: (min, max) => (min + max) / 2,
  state: () => 0,
};

function preview(state: GameState, choice: Choice): Outcome {
  return choice.resolve({ state: structuredClone(state), rng: neutral });
}

function rel(outcome: Outcome, who: string, key: 'affection' | 'trust'): number {
  return (outcome.rel ?? []).filter((r) => r.who === who).reduce((sum, r) => sum + (r[key] ?? 0), 0);
}

type Scorer = (state: GameState, choice: Choice, outcome: Outcome) => number;

const fx = (o: Outcome, key: keyof NonNullable<Outcome['effects']>) => o.effects?.[key] ?? 0;

const SCORERS: Record<string, Scorer> = {
  'underage-party-incident': (s, c) => (s.currentEventId === 'party' && c.id === 'drink' ? 100 : 0),
  'academic-warning': (_s, c, o) =>
    -3 * fx(o, 'termScore') + fx(o, 'stress') - 0.5 * fx(o, 'energy') - 0.5 * fx(o, 'health') +
    (o.job && o.job.load === 'heavy' ? 30 : 0) + (c.id === 'extra' ? 10 : 0),
  'moving-out': (_s, c, o) => fx(o, 'money') + (o.job ? 40 : 0) + (c.id === 'hire' ? 40 : 0),
  'friend-crashout': (_s, _c, o) => rel(o, 'friend', 'affection'),
  'friendship-conflict': (s, c, o) =>
    s.currentEventId === 'friend-crashout' ? (c.id === 'negative' ? 100 : 0) : rel(o, 'friend', 'affection') - 2 * rel(o, 'friend', 'trust'),
  scholarship: (_s, _c, o) => 2 * fx(o, 'termScore') - fx(o, 'stress') + (o.recommendations ?? 0) * 5,
  'unexpected-expense': (_s, _c, o) => fx(o, 'money'),
  'roommate-conflict': (_s, _c, o) => -rel(o, 'roommate', 'affection'),
  'internship-offer': (_s, _c, o) => 2 * fx(o, 'termScore') + 5 * (o.projects ?? 0) + fx(o, 'network'),
  'graduation-job-offer': (_s, _c, o) =>
    fx(o, 'termScore') + (o.applications ?? 0) * 0.5 + (o.interviews ?? 0) * 20 - (o.flags?.rescinded ? 50 : 0),
  'friend-support': (_s, _c, o) => 2 * rel(o, 'friend', 'affection') + 2 * rel(o, 'friend', 'trust') + fx(o, 'stress'),
  'friend-reconcile': (s, c, o) => {
    if (s.currentEventId === 'friend-crashout') return c.id === 'negative' ? 100 : 0;
    if (s.currentEventId === 'friendship-conflict') return c.id === 'cut-off' ? 100 : 0;
    return s.cast.friend.status === 'ended' ? -Math.abs(Math.min(0, rel(o, 'friend', 'affection'))) : rel(o, 'friend', 'affection') - 2 * rel(o, 'friend', 'trust');
  },
};

export function search(target: string, scorer: Scorer, maxSeed = 4000): { seed: number; choices: string[] } | null {
  for (let seed = 1; seed <= maxSeed; seed += 1) {
    const explore = makeRng(seed * 31 + 7);
    let state = startGame(rollLife(seed));
    const path: string[] = [];
    for (let step = 0; step < 260; step += 1) {
      if (state.phase === 'play' && state.currentEventId === target) return { seed, choices: path };
      if (state.phase === 'ending' || state.phase === 'dead') break;
      if (state.phase === 'outcome') {
        state = continueGame(state);
        continue;
      }
      const options = currentChoices(state).filter((c) => !c.disabled?.(state) && !FATAL.has(c.id));
      if (!options.length) break;
      let pick = options[explore.int(0, options.length - 1)]!;
      if (!explore.chance(0.25)) {
        let best = -Infinity;
        for (const option of options) {
          const score = scorer(state, option, preview(state, option)) + explore.next() * 0.01;
          if (score > best) {
            best = score;
            pick = option;
          }
        }
      }
      path.push(pick.id);
      state = choose(state, pick.id);
    }
  }
  return null;
}

it('finds reachability witnesses', () => {
  const out: Record<string, { seed: number; choices: string[] }> = {};
  for (const target of PROJECT_EVENT_IDS) {
    const found = search(target, SCORERS[target] ?? (() => 0));
    if (!found) throw new Error(`no witness for ${target}`);
    out[target] = found;
    console.log(target, 'seed', found.seed, 'steps', found.choices.length);
  }
  writeFileSync('tests/fixtures/reachability.json', `${JSON.stringify(out, null, 1)}\n`);
}, 600000);
