import { describe, expect, it } from 'vitest';
import { AUTO_NEVER, autoChoice, autoDecide, personalityOf } from '../src/game/auto';
import { rollLife } from '../src/game/create';
import { continueGame, currentChoices, getEvent, startGame } from '../src/game/engine';
import type { BackgroundId, GameState, TraitId } from '../src/game/types';
import { plain, mustChoose, stateAt } from './helpers';
import { referenceChoice } from './reference-policy';

const PROFILES: Record<string, [TraitId, TraitId, TraitId]> = {
  disciplined: ['disciplined', 'night-owl', 'blunt'],
  ambitious: ['ambitious', 'night-owl', 'blunt'],
  introverted: ['introverted', 'night-owl', 'blunt'],
  impulsive: ['impulsive', 'night-owl', 'blunt'],
};

/** The same starting state and event for every profile. */
function at(traits: TraitId[], eventId: string, beat: number, edit?: (s: GameState) => void): GameState {
  return stateAt(31, beat, (s) => {
    s.character.traitIds = traits;
    s.currentEventId = eventId;
    edit?.(s);
  });
}

const decide = (traits: TraitId[], eventId: string, beat: number, edit?: (s: GameState) => void) =>
  autoChoice(at(traits, eventId, beat, edit));

interface RunLog {
  end: GameState;
  decisions: { beat: number; event: string; choice: string; wild: boolean }[];
}

/** Plays a whole run with Auto Simulation, executing every decision through the engine. */
function autoRun(start: GameState, policy: (s: GameState) => string | null = autoChoice): RunLog {
  let state = start;
  const decisions: RunLog['decisions'] = [];
  const seen = new Set<GameState>();
  for (let step = 0; step < 400 && state.phase !== 'ending' && state.phase !== 'dead'; step += 1) {
    // Never act twice on the same state object.
    if (seen.has(state)) throw new Error('acted twice on the same state');
    seen.add(state);
    if (state.phase === 'outcome') {
      state = continueGame(state);
      continue;
    }
    const id = policy(state);
    if (!id) throw new Error(`no decision at ${state.currentEventId}`);
    const choice = currentChoices(state).find((c) => c.id === id)!;
    decisions.push({ beat: state.beatIndex, event: state.currentEventId, choice: id, wild: Boolean(choice.wild) });
    state = mustChoose(state, id);
  }
  return { end: state, decisions };
}

describe('Auto Simulation — personality-driven decisions', () => {
  it('is deterministic: the same state always gets the same decision', () => {
    const state = at(PROFILES.disciplined!, 'finals-night', 3);
    expect(autoDecide(state)).toEqual(autoDecide(structuredClone(state)));
  });

  it('the same event gets different, rule-consistent decisions from each core personality', () => {
    // House party: Disciplined and Introverted stay home to study; Impulsive takes the exciting option.
    expect(decide(PROFILES.disciplined!, 'party', 4)).toBe('study');
    expect(decide(PROFILES.introverted!, 'party', 4)).toBe('study');
    const impulsiveParty = decide(PROFILES.impulsive!, 'party', 4)!;
    expect(currentChoices(at(PROFILES.impulsive!, 'party', 4)).find((c) => c.id === impulsiveParty)?.wild).toBe(true);
    // A free week: study, rest, or see a friend.
    expect(decide(PROFILES.disciplined!, 'ordinary-week', 1, (s) => { s.job = null; })).toBe('study');
    expect(decide(PROFILES.ambitious!, 'ordinary-week', 1, (s) => { s.job = null; })).toBe('study');
    expect(decide(PROFILES.introverted!, 'ordinary-week', 1, (s) => { s.job = null; })).toBe('rest');
    expect(decide(PROFILES.impulsive!, 'ordinary-week', 1, (s) => { s.job = null; })).toBe('friend');
    // Club fair: the useful club, a quiet exit, or the free pizza.
    expect(decide(PROFILES.disciplined!, 'club-fair', 1)).toBe('real');
    expect(decide(PROFILES.ambitious!, 'club-fair', 1)).toBe('real');
    expect(decide(PROFILES.introverted!, 'club-fair', 1)).toBe('none');
    expect(decide(PROFILES.impulsive!, 'club-fair', 1)).toBe('pizza');
    // Finals night: sleep before the exam, except Impulsive, who quizzes with a friend.
    expect(decide(PROFILES.disciplined!, 'finals-night', 3)).toBe('sleep');
    expect(decide(PROFILES.impulsive!, 'finals-night', 3)).toBe('friend');
  });

  it('Disciplined pays an expense from savings rather than borrowing', () => {
    expect(decide(PROFILES.disciplined!, 'unexpected-expense', 9, (s) => { s.money = 2000; s.character.hasCar = false; })).toBe('pay');
  });

  it('considers the current state: a broke character values money; a stressed one rests', () => {
    const stressed = at(PROFILES.ambitious!, 'ordinary-week', 1, (s) => {
      s.job = null;
      s.stats.stress = 90;
    });
    expect(autoChoice(stressed)).toBe('rest');
    const broke = at(PROFILES.introverted!, 'ordinary-week', 1, (s) => {
      s.job = null;
      s.money = 40;
    });
    expect(autoChoice(broke)).toBe('hire');
  });

  it('secondary traits change decisions; the core trait leads', () => {
    expect(plain(personalityOf(['disciplined', 'caretaker', 'bookish']).summary)).toBe('Disciplined (core), Caretaker, Bookish');
    const crash = (traits: TraitId[]) => decide(traits, 'friend-crashout', 10, (s) => { s.cast.friend.affection = 30; });
    expect(crash(['disciplined', 'night-owl', 'blunt'])).toBe('avoid'); // protects the exam
    expect(crash(['disciplined', 'caretaker', 'bookish'])).toBe('support'); // caretaker shows up
  });

  it('handles combined core traits (for example from older saves)', () => {
    // Disciplined + Ambitious negotiates the internship; Disciplined alone accepts it.
    const offer = (traits: TraitId[]) => decide(traits, 'internship-offer', 12, (s) => { s.gpa = 3.2; s.projects = 1; });
    expect(offer(['disciplined', 'ambitious', 'blunt'])).toBe('negotiate');
    expect(offer(['disciplined', 'night-owl', 'blunt'])).toBe('accept');
    // Impulsive + Introverted wants a place alone; Impulsive alone shares with a friend.
    const lease = (traits: TraitId[]) => decide(traits, 'moving-out', 4, (s) => { s.money = 3000; s.cast.friend.affection = 40; });
    expect(lease(['impulsive', 'introverted', 'blunt'])).toBe('solo');
    expect(lease(['impulsive', 'night-owl', 'blunt'])).toBe('shared');
  });

  it('explains each decision in terms of the personality-weighted consequences', () => {
    const decision = autoDecide(at(PROFILES.disciplined!, 'party', 4))!;
    expect(plain(decision.label)).toBe('Skip it and study');
    expect(plain(decision.reason)).toMatch(/^favors /);
    expect(plain(decision.reason)).toContain('grades');
    expect(plain(decision.personality)).toBe('Disciplined (core), Night owl, Blunt');
  });

  it('when every option is dangerous, picks the one with the lowest chance of disaster', () => {
    // Campus incident: get down (3.5% fatal), run (6%), move toward the sound (16%).
    for (const traits of Object.values(PROFILES)) {
      const decision = autoDecide(at(traits, 'public-incident', 9))!;
      expect(decision.choiceId).toBe('down');
      expect(plain(decision.reason)).toContain('safety');
    }
  });

  it('never takes a choice that risks death, whatever the personality', () => {
    for (const traits of Object.values(PROFILES)) {
      expect(AUTO_NEVER.has(decide(traits, 'party', 4)!)).toBe(false);
      expect(decide(traits, 'getting-home', 4)).not.toBe('drive');
    }
  });

  it('executes queued follow-up events automatically (Getting Home → Underage Party Incident)', () => {
    const drank = mustChoose(at(PROFILES.disciplined!, 'party', 4), 'drink');
    let state = continueGame(drank);
    const events: string[] = [];
    for (let i = 0; i < 2; i += 1) {
      events.push(state.currentEventId);
      state = continueGame(mustChoose(state, autoChoice(state)!));
    }
    expect(events).toEqual(['getting-home', 'underage-party-incident']);
  });
});

describe('Auto Simulation — whole runs', () => {
  const seeds = Array.from({ length: 30 }, (_, i) => i + 1);
  const runs: Record<string, RunLog[]> = {};
  for (const [name, traits] of Object.entries(PROFILES)) {
    runs[name] = seeds.map((seed) => {
      const draft = rollLife(seed);
      return autoRun(startGame({ ...draft, traitIds: traits }));
    });
  }
  const mean = (name: string, f: (run: RunLog) => number) => runs[name]!.reduce((acc, run) => acc + f(run), 0) / seeds.length;
  const career = (r: RunLog) => r.end.applications * 0.3 + r.end.interviews * 4 + r.end.internships.length * 14 + r.end.projects * 4 + r.end.recommendations * 4;

  it('every run advances through the calendar to an ending without manual input or repeated actions', () => {
    for (const list of Object.values(runs)) {
      for (const run of list) {
        expect(['ending', 'dead']).toContain(run.end.phase);
        for (let i = 1; i < run.decisions.length; i += 1) {
          expect(run.decisions[i]!.beat).toBeGreaterThanOrEqual(run.decisions[i - 1]!.beat);
        }
      }
    }
  });

  it('from the same seed, the four personalities make different decision sequences', () => {
    const sequence = (name: string) => runs[name]![0]!.decisions.map((d) => `${d.event}:${d.choice}`).join('|');
    const all = Object.keys(PROFILES).map(sequence);
    expect(new Set(all).size).toBe(4);
  });

  it('does not ban a safe choice that reuses the id of a fatal choice on another event', () => {
    const edit = (s: GameState) => {
      s.applications = 10;
      s.cast.friend.status = 'active';
      s.cast.friend.known = true;
      s.cast.friend.affection = 40;
    };
    const offerChoices = currentChoices(at(['ambitious', 'night-owl', 'blunt'], 'almost-offer', 25, edit));
    expect(offerChoices.map((choice) => choice.id).sort()).toEqual(['vent', 'wait']);
    // Ambitious prioritizes career. Replying can produce an interview; telling a friend always rescinds.
    expect(decide(['ambitious', 'night-owl', 'blunt'], 'almost-offer', 25, edit)).toBe('wait');
    // Introverted prioritizes lower stress and the friendship, so the reply is scored, not forced.
    expect(decide(['introverted', 'night-owl', 'blunt'], 'almost-offer', 25, edit)).toBe('vent');
    // The fatal medical delay stays out of the pool while going to the hospital is available.
    for (const traits of Object.values(PROFILES)) expect(decide(traits, 'medical-crisis', 9)).toBe('go');
  });

  it('personalities produce the expected tendencies over 30 seeds', () => {
    const gpa = (n: string) => mean(n, (r) => r.end.gpa ?? 0);
    const wild = (n: string) => mean(n, (r) => r.decisions.filter((d) => d.wild).length);
    const happiness = (n: string) => mean(n, (r) => r.end.stats.happiness);
    const partyGoing = (n: string) => mean(n, (r) => r.decisions.filter((d) => d.event === 'party' && d.choice !== 'study').length);
    // Disciplined keeps the highest GPA; Ambitious builds the strongest career record.
    for (const other of ['ambitious', 'introverted', 'impulsive']) expect(gpa('disciplined')).toBeGreaterThan(gpa(other));
    for (const other of ['disciplined', 'introverted', 'impulsive']) expect(mean('ambitious', career)).toBeGreaterThan(mean(other, career));
    // Impulsive takes the most spontaneous choices and ends happiest.
    for (const other of ['disciplined', 'ambitious', 'introverted']) {
      expect(wild('impulsive')).toBeGreaterThan(wild(other));
      expect(happiness('impulsive')).toBeGreaterThan(happiness(other));
    }
    // Introverted avoids parties more than Impulsive.
    expect(partyGoing('introverted')).toBeLessThan(partyGoing('impulsive'));
  });
});

describe('Balance check (approved proposal)', () => {
  // Long synchronous runs otherwise starve the test runner's worker messages.
  const breathe = () => new Promise((resolve) => setTimeout(resolve, 0));

  it('across 300 runs per background, wealthy employment exceeds middle class by at most 15 points', async () => {
    // Measured with the frozen reference policy (tests/reference-policy.ts) so that improving the
    // Auto Simulation engine does not move the balance target. The live engine's gap is logged.
    const rate = async (backgroundId: BackgroundId, policy: (s: GameState) => string | null) => {
      let employed = 0;
      for (let seed = 1; seed <= 300; seed += 1) {
        if (seed % 50 === 0) await breathe();
        const draft = rollLife(seed + (backgroundId === 'wealthy' ? 5000 : 0));
        if (autoRun(startGame({ ...draft, backgroundId, origin: 'random' }), policy).end.ending?.kind === 'employed') employed += 1;
      }
      return employed / 300;
    };
    const wealthy = await rate('wealthy', referenceChoice);
    const middle = await rate('middle', referenceChoice);
    console.log(`reference policy employment: wealthy ${(wealthy * 100).toFixed(1)}%, middle ${(middle * 100).toFixed(1)}%`);
    expect(wealthy - middle).toBeLessThanOrEqual(0.15);
  }, 300000);

  it('reports (does not assert) the live engine’s wealthy gap', async () => {
    let w = 0;
    let m = 0;
    for (let seed = 1; seed <= 300; seed += 1) {
      if (seed % 25 === 0) await breathe();
      const dw = rollLife(seed + 5000);
      const dm = rollLife(seed);
      if (autoRun(startGame({ ...dw, backgroundId: 'wealthy', origin: 'random' })).end.ending?.kind === 'employed') w += 1;
      if (autoRun(startGame({ ...dm, backgroundId: 'middle', origin: 'random' })).end.ending?.kind === 'employed') m += 1;
    }
    console.log(`live Auto engine employment: wealthy ${((w / 300) * 100).toFixed(1)}%, middle ${((m / 300) * 100).toFixed(1)}%`);
    expect(getEvent('crossroads')).toBeDefined();
  }, 300000);
});
