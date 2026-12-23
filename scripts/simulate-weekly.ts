import { autoChoice } from '../src/game/auto';
import { rollLife } from '../src/game/create';
import { choose, continueGame, currentChoices, liveWeek, startGame } from '../src/game/engine';
import type { CoreTraitId } from '../src/game/traits';
import type { GameState, Pace } from '../src/game/types';
import { autoPlanWeek } from '../src/game/weekAuto';

/** Balance report: whole runs under Auto Simulation, weekly pace vs classic, by core trait. */
function play(seed: number, pace: Pace, core?: CoreTraitId): { state: GameState; turns: number; events: number } {
  const draft = { ...rollLife(seed), pace };
  if (core) draft.traitIds = [core, draft.traitIds[1], draft.traitIds[2]];
  let state = startGame(draft);
  let turns = 0;
  let events = 0;
  for (let step = 0; step < 2000; step += 1) {
    if (state.phase === 'ending' || state.phase === 'dead') break;
    if (state.phase === 'week') {
      state = liveWeek(state, autoPlanWeek(state).plan);
      turns += 1;
    } else if (state.phase === 'outcome') {
      state = continueGame(state);
    } else {
      const id = autoChoice(state) ?? currentChoices(state)[0]?.id;
      if (!id) break;
      state = choose(state, id);
      events += 1;
    }
  }
  return { state, turns, events };
}

const N = Number(process.env.N ?? 40);
for (const pace of ['classic', 'weekly'] as const) {
  for (const core of ['disciplined', 'ambitious', 'introverted', 'impulsive'] as const) {
    const rows = Array.from({ length: N }, (_, i) => play(1000 + i * 7, pace, core));
    const avg = (fn: (s: GameState) => number) => rows.reduce((acc, row) => acc + fn(row.state), 0) / rows.length;
    const endings: Record<string, number> = {};
    for (const row of rows) endings[row.state.ending?.kind ?? row.state.phase] = (endings[row.state.ending?.kind ?? row.state.phase] ?? 0) + 1;
    const totals: Record<string, number> = {};
    for (const row of rows) for (const [k, v] of Object.entries(row.state.life.totals)) totals[k] = (totals[k] ?? 0) + (v ?? 0) / rows.length;
    console.log(
      `${pace.padEnd(7)} ${core.padEnd(11)} gpa ${avg((s) => s.gpa ?? 0).toFixed(2)} debt ${Math.round(avg((s) => s.debt))}`
      + ` money ${Math.round(avg((s) => s.money))} stress ${avg((s) => s.stats.stress).toFixed(0)} happy ${avg((s) => s.stats.happiness).toFixed(0)}`
      + ` energy ${avg((s) => s.stats.energy).toFixed(0)} friend ${avg((s) => s.cast.friend.affection).toFixed(0)} apps ${avg((s) => s.applications).toFixed(1)}`
      + ` skills ${avg((s) => s.stats.skills).toFixed(0)} network ${avg((s) => s.stats.network).toFixed(0)}`
      + ` turns ${(rows.reduce((a, r) => a + r.turns, 0) / rows.length).toFixed(0)} events ${(rows.reduce((a, r) => a + r.events, 0) / rows.length).toFixed(0)}`,
    );
    console.log('   endings', JSON.stringify(endings));
    if (pace === 'weekly') {
      console.log('   slots/run', JSON.stringify(Object.fromEntries(Object.entries(totals).map(([k, v]) => [k, Math.round(v)]))));
    }
  }
}
