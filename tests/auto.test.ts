import { describe, expect, it } from 'vitest';
import { AUTO_NEVER, autoChoice, autoDecide } from '../src/game/auto';
import { rollLife } from '../src/game/create';
import { choose, continueGame, currentChoices, startGame } from '../src/game/engine';
import type { BackgroundId, GameState, TraitId } from '../src/game/types';
import { stateAt } from './helpers';

const at = (core: TraitId, eventId: string, beat = 3) =>
  stateAt(77, beat, (s) => {
    s.character.traitIds = [core, 'night-owl', 'blunt'];
    s.currentEventId = eventId;
  });

/** Plays a whole run with Auto Simulation only. */
function autoRun(start: GameState): GameState {
  let state = start;
  for (let step = 0; step < 300 && state.phase !== 'ending' && state.phase !== 'dead'; step += 1) {
    if (state.phase === 'outcome') {
      state = continueGame(state);
      continue;
    }
    const id = autoChoice(state);
    if (!id) throw new Error(`no auto choice at ${state.currentEventId}`);
    const next = choose(state, id);
    if (next === state) throw new Error(`auto choice ${id} rejected at ${state.currentEventId}`);
    state = next;
  }
  return state;
}

describe('Auto Simulation (rule-based)', () => {
  it('is deterministic: the same state always gets the same choice', () => {
    const state = at('disciplined', 'finals-night');
    expect(autoChoice(state)).toBe(autoChoice(structuredClone(state)));
  });

  it('different personalities make different decisions in the same situation', () => {
    // finals-night: sleep (+5 grades, −6 stress), grind (+8 grades, +8 stress), quiz a friend (+social), skip.
    expect(autoDecide(at('disciplined', 'finals-night'))).toMatchObject({ choiceId: 'sleep', rule: 'disciplined' });
    expect(autoDecide(at('ambitious', 'finals-night'))).toMatchObject({ choiceId: 'grind', rule: 'ambitious' });
    expect(autoDecide(at('introverted', 'finals-night'))).toMatchObject({ choiceId: 'sleep', rule: 'introverted' });
    expect(autoDecide(at('impulsive', 'finals-night'))).toMatchObject({ choiceId: 'friend', rule: 'impulsive' });
  });

  it('considers the current state, not just the personality', () => {
    const calm = at('introverted', 'ordinary-week', 1);
    calm.job = null;
    const stressed = structuredClone(calm);
    stressed.stats.stress = 90;
    expect(autoChoice(stressed)).toBe('rest');
  });

  it('never takes a choice that risks death or a record, even when impulsive', () => {
    for (const core of ['impulsive', 'ambitious', 'disciplined', 'introverted'] as TraitId[]) {
      const party = at(core, 'party', 4);
      expect(AUTO_NEVER.has(autoChoice(party)!)).toBe(false);
      const home = at(core, 'getting-home', 4);
      expect(autoChoice(home)).not.toBe('drive');
    }
  });

  it('only impulsive characters take "wild" choices', () => {
    const wildIds = (s: GameState) => currentChoices(s).filter((c) => c.wild).map((c) => c.id);
    const state = at('disciplined', 'party', 4);
    expect(wildIds(state)).toContain('dj');
    expect(autoChoice(state)).not.toBe('dj');
  });

  it('plays a full run to an ending for every core trait', () => {
    for (const core of ['introverted', 'ambitious', 'impulsive', 'disciplined'] as TraitId[]) {
      for (const seed of [11, 12, 13]) {
        const draft = rollLife(seed);
        const end = autoRun(startGame({ ...draft, traitIds: [core, draft.traitIds[1], draft.traitIds[2]] }));
        expect(['ending', 'dead']).toContain(end.phase);
      }
    }
  });

  it('balance check: across 300 auto runs per background, wealthy employment exceeds middle class by at most 15 points', () => {
    const rate = (backgroundId: BackgroundId) => {
      let employed = 0;
      for (let seed = 1; seed <= 300; seed += 1) {
        const draft = rollLife(seed + (backgroundId === 'wealthy' ? 5000 : 0));
        const end = autoRun(startGame({ ...draft, backgroundId, origin: 'random' }));
        if (end.ending?.kind === 'employed') employed += 1;
      }
      return employed / 300;
    };
    const wealthy = rate('wealthy');
    const middle = rate('middle');
    console.log(`employment: wealthy ${(wealthy * 100).toFixed(1)}%, middle ${(middle * 100).toFixed(1)}%`);
    expect(wealthy - middle).toBeLessThanOrEqual(0.15);
  }, 120000);
});
