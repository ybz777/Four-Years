import { writeFileSync } from 'node:fs';
import { autoChoice } from '../src/game/auto';
import { rollLife } from '../src/game/create';
import { choose, continueGame, currentChoices, getEvent, liveWeek, startGame } from '../src/game/engine';
import { conditionLine } from '../src/game/presentation';
import { en } from '../src/i18n/text';
import type { GameState, Pace } from '../src/game/types';
import { autoPlanWeek } from '../src/game/weekAuto';

/**
 * Records every player-facing string the engine produces along deterministic runs, rendered
 * in English. Used to prove that localizing the engine did not change a single English word.
 */
export function corpus(seeds: number[]): string[] {
  const out: string[] = [];
  const push = (value: unknown) => {
    if (typeof value === 'string') out.push(en(value));
  };
  for (const seed of seeds) {
    for (const pace of ['classic', 'weekly'] as Pace[]) {
      let state: GameState = startGame({ ...rollLife(seed), pace });
      for (let step = 0; step < 1500 && state.phase !== 'ending' && state.phase !== 'dead'; step += 1) {
        push(conditionLine(state));
        if (state.phase === 'week') {
          state = liveWeek(state, autoPlanWeek(state).plan);
          state.life.report?.lines.forEach(push);
          state.life.report?.deltas.forEach(push);
          push(state.life.report?.label);
          continue;
        }
        if (state.phase === 'outcome') {
          push(state.outcome?.title);
          push(state.outcome?.text);
          state.outcome?.deltas.forEach(push);
          state = continueGame(state);
          push(state.banner);
          push(state.upkeepNote);
          continue;
        }
        const event = getEvent(state.currentEventId);
        push(event.title);
        push(event.narration(state));
        const speaker = event.speaker?.(state);
        push(speaker?.line);
        for (const choice of currentChoices(state)) {
          push(choice.label);
          push(choice.detail);
          push(choice.disabled?.(state) ?? undefined);
        }
        state = choose(state, autoChoice(state) ?? currentChoices(state)[0]!.id);
      }
      state.memories.forEach((memory) => push(memory.text));
      for (const person of Object.values(state.cast)) person.memories.forEach(push);
      const ending = state.ending;
      if (ending) {
        [ending.headline, ending.outcome, ending.detail, ending.message, ending.postscript, ending.major, ending.role, ending.employer, ending.program].forEach(push);
        ending.chapters.forEach((chapter) => { push(chapter.year); chapter.lines.forEach(push); });
      }
    }
  }
  return out;
}

if (process.argv[2]) {
  const seeds = Array.from({ length: Number(process.env.SEEDS ?? 12) }, (_, i) => 300 + i * 17);
  writeFileSync(process.argv[2], JSON.stringify(corpus(seeds)));
  console.log('wrote', process.argv[2]);
}
