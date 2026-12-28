import { describe, expect, it } from 'vitest';
import { autoChoice } from '../src/game/auto';
import { rollLife } from '../src/game/create';
import { offerKind } from '../src/game/daily/careerChain';
import { activeChain, canStart, chainDefs, dueChain, MAX_ACTIVE, stepChains, validateChains, type ChainStep } from '../src/game/daily/chains';
import { EMPLOYERS, relevance } from '../src/game/daily/employers';
import { isDailyEvent } from '../src/game/daily/events';
import { enterDaily } from '../src/game/daily/loop';
import { TRIGGERS } from '../src/game/daily/triggers';
import { choose, continueGame, currentChoices, getEvent, hasEvent, startGame } from '../src/game/engine';
import { assess, buildEnding } from '../src/game/finale';
import { graduationOf } from '../src/game/graduation';
import { MAJORS } from '../src/game/majors';
import { meetSomeone } from '../src/game/npc/world';
import { restoreRng } from '../src/game/rng';
import { migrate } from '../src/game/save';
import { BACKDROPS, pickBackdrop, type Backdrop } from '../src/game/scenes';
import type { GameState } from '../src/game/types';
import { romanceOpen } from '../src/game/daily/romanceChain';
import { CALDER, degreeFor, honorsFor } from '../src/game/world';
import { en } from '../src/i18n/text';
import { firstSafeChoice, mustChoose } from './helpers';

function firstDaily(seed: number): GameState {
  const state = startGame({ ...rollLife(seed), pace: 'life' });
  return continueGame(mustChoose(state, firstSafeChoice(state)));
}

function stage(state: GameState, id: string, variant = 0): GameState {
  const next = structuredClone(state);
  next.currentEventId = id;
  next.daily!.scene = { variant, span: 1, carried: [] };
  return next;
}

function reload(state: GameState): GameState {
  const result = migrate(JSON.parse(JSON.stringify(state)));
  if ('error' in result) throw new Error(result.error);
  return result.state;
}

/** Opens the next due chain stage in place. */
function advance(state: GameState): GameState {
  const next = structuredClone(state);
  const week = next.week ?? { turns: [{ label: 'x', term: next.time.term, weeks: 1, inSession: true }], index: 0 };
  if (week.index >= week.turns.length) week.index = week.turns.length - 1;
  next.week = week;
  for (const run of next.daily!.chains?.active ?? []) run.due = Math.min(run.due, next.daily!.played);
  if (next.daily!.chains) next.daily!.chains.streak = 0;
  enterDaily(next);
  return next;
}

function start(state: GameState, step: ChainStep): GameState {
  const next = structuredClone(state);
  stepChains(next, { event: 'test', choice: 'go' }, step);
  return advance(next);
}

function senior(seed = 5): GameState {
  const s = firstDaily(seed);
  s.time.year = 4;
  s.gpa = 3.6;
  s.stats.skills = 70;
  s.stats.network = 60;
  return s;
}

describe('Event chains', () => {
  it('declares only valid transitions and triggers', () => {
    expect(validateChains()).toEqual([]);
    for (const trigger of TRIGGERS) expect(hasEvent(trigger.event), trigger.event).toBe(true);
  });

  it('remembers the choice that started a chain and refuses duplicates', () => {
    const s = senior();
    stepChains(s, { event: 'career-fair', choice: 'one' }, { chain: 'career', to: 'lead', data: { employer: 'tech' } });
    stepChains(s, { event: 'career-fair', choice: 'circuit' }, { chain: 'career', to: 'lead', data: { employer: 'finance' } });
    expect(s.daily!.chains!.active).toHaveLength(1);
    const run = activeChain(s, 'career')!;
    expect(run.origin).toEqual({ event: 'career-fair', choice: 'one' });
    expect(run.data.employer).toBe('tech');
    expect(canStart(s, 'research')).toBe(false);
  });

  it('refuses undeclared entries and transitions', () => {
    const s = senior();
    stepChains(s, { event: 'x', choice: 'y' }, { chain: 'career', to: 'verdict' });
    expect(activeChain(s, 'career')).toBeUndefined();
    const lead = start(s, { chain: 'career', to: 'lead', data: { employer: 'tech' } });
    stepChains(lead, { event: 'daily-career-lead', choice: 'apply' }, { chain: 'career', to: 'verdict' });
    expect(activeChain(lead, 'career')).toBeUndefined();
  });

  it('caps running chains and ends them when the situation changes', () => {
    const s = senior();
    const npc = meetSomeone(s, restoreRng(3), 'party', true)!;
    s.money = 100;
    for (const def of chainDefs()) stepChains(s, { event: 'x', choice: 'y' }, { chain: def.id, to: def.entry[0], npc: npc.id });
    expect(s.daily!.chains!.active.length).toBeLessThanOrEqual(MAX_ACTIVE);

    const t = senior();
    const friend = meetSomeone(t, restoreRng(3), 'party', true)!;
    stepChains(t, { event: 'daily-meet', choice: 'chat' }, { chain: 'friendship', to: 'text', npc: friend.id, delay: 0 });
    t.world.npcs[friend.id]!.gone = true;
    expect(dueChain(t)).toBeNull();
    expect(t.daily!.chains!.history.at(-1)!.outcome).toBe('npc-gone');
  });

  it('runs a career fair through application, interview and a verdict', () => {
    const results = new Set<string>();
    const paths = new Set<string>();
    for (let seed = 1; seed <= 30; seed += 1) {
      let s = stage(senior(), 'daily-career-fair', seed % EMPLOYERS.length);
      s.daily!.rng = seed * 7919;
      s = mustChoose(s, 'one');
      if (!activeChain(s, 'career')) {
        results.add('nothing');
        continue;
      }
      s = advance(reload(s));
      expect(s.currentEventId).toBe('daily-career-lead');
      expect(activeChain(s, 'career')!.parent).toEqual({ event: 'daily-career-fair', choice: 'one' });
      s = mustChoose(s, 'apply');
      if (!activeChain(s, 'career')) {
        results.add('screened-out');
        continue;
      }
      s = advance(s);
      expect(s.currentEventId).toBe('daily-career-invite');
      expect(en(getEvent(s.currentEventId).narration(s))).toMatch(/scheduled for/);
      s = advance(mustChoose(s, 'prepare'));
      expect(s.currentEventId).toBe('daily-career-interview');
      while (s.currentEventId === 'daily-career-interview') {
        s = mustChoose(s, 'thorough');
        if (!activeChain(s, 'career')) break;
        s = advance(s);
      }
      if (s.currentEventId === 'daily-career-verdict') {
        const kind = offerKind(s, activeChain(s, 'career')!);
        s = mustChoose(s, currentChoices(s)[0]!.id);
        if (kind === 'job') expect(s.flags.earlyOfferEmployer).toBeTruthy();
        if (kind === 'internship') expect(s.internships.length).toBeGreaterThan(0);
      }
      const record = s.daily!.chains!.history.at(-1)!;
      results.add(record.outcome);
      paths.add(record.path.join('>'));
    }
    expect(results.size).toBeGreaterThanOrEqual(3);
    expect(paths.size).toBeGreaterThanOrEqual(2);
  });

  it('preparation improves interview results', () => {
    const avg = (choice: string) => {
      let total = 0;
      let n = 0;
      for (let seed = 1; seed <= 40; seed += 1) {
        const s = start(senior(), { chain: 'career', to: 'invite', data: { employer: 'tech' } });
        const i = advance(mustChoose(s, 'prepare'));
        i.daily!.rng = seed * 104729;
        const after = mustChoose(i, choice);
        const score = activeChain(after, 'career')?.data.score;
        if (typeof score === 'number') {
          total += score;
          n += 1;
        }
      }
      return total / n;
    };
    expect(avg('thorough')).toBeGreaterThan(avg('late'));
  });

  it('matches employers to the major', () => {
    const s = senior();
    s.character.majorId = 'cs';
    const tech = EMPLOYERS.find((e) => e.id === 'tech')!;
    const gov = EMPLOYERS.find((e) => e.id === 'government')!;
    expect(relevance(s, tech)).toBeGreaterThan(relevance(s, gov));
    s.character.majorId = 'political-science';
    expect(relevance(s, gov)).toBeGreaterThan(relevance(s, tech));
  });

  it('every chain stage resolves and every chain ends', () => {
    const base = senior(8);
    const npc = meetSomeone(base, restoreRng(4), 'class', true)!;
    base.money = 150;
    for (const def of chainDefs()) {
      let s = start(base, { chain: def.id, to: def.entry[0], npc: npc.id, data: { employer: 'tech', job: 'campus' } });
      for (let i = 0; i < 12 && activeChain(s, def.id); i += 1) {
        const choice = currentChoices(s).find((c) => !c.disabled?.(s))!;
        s = mustChoose(s, choice.id);
        if (activeChain(s, def.id)) s = advance(s);
      }
      expect(activeChain(s, def.id), def.id).toBeUndefined();
      expect(s.daily!.chains!.history.some((h) => h.chain === def.id), def.id).toBe(true);
    }
  });

  it('plays chains during a full life without crowding it', () => {
    let s = startGame({ ...rollLife(33), pace: 'life' });
    let streak = 0;
    let worst = 0;
    for (let i = 0; i < 1500 && s.phase !== 'ending' && s.phase !== 'dead'; i += 1) {
      if (s.phase === 'play' && isDailyEvent(s.currentEventId)) {
        streak = s.daily!.chains?.streak ?? 0;
        worst = Math.max(worst, streak);
      }
      s = s.phase === 'outcome' ? continueGame(s) : choose(s, autoChoice(s) ?? firstSafeChoice(s));
    }
    expect(s.ending).not.toBeNull();
    expect(s.daily!.chains!.history.length).toBeGreaterThan(0);
    expect(worst).toBeLessThanOrEqual(2);
  });

  it('loads a life save from before chains existed', () => {
    const s = firstDaily(3);
    delete s.daily!.chains;
    delete s.daily!.variants;
    delete s.daily!.last;
    delete s.daily!.featured;
    delete s.daily!.story;
    const loaded = reload(s);
    const next = continueGame(mustChoose(loaded, firstSafeChoice(loaded)));
    expect(next.phase).toBe('play');
  });
});

function finished(gpa: number, kind: 'employed' | 'unemployed' = 'employed'): GameState {
  const s = startGame({ ...rollLife(12), pace: 'life' });
  s.character.name = 'Jordan Reyes';
  s.character.majorId = 'cs';
  s.time.year = 4;
  s.gpa = gpa;
  s.credits = 120;
  s.outlook = assess(s, restoreRng(1));
  s.ending = buildEnding(s, restoreRng(2), { kind });
  s.phase = 'ending';
  return s;
}

describe('Graduation', () => {
  it('awards Latin honors from the cumulative GPA', () => {
    expect(honorsFor(CALDER, 3.85, true)?.id).toBe('summa-cum-laude');
    expect(honorsFor(CALDER, 3.65, true)?.id).toBe('magna-cum-laude');
    expect(honorsFor(CALDER, 3.45, true)?.id).toBe('cum-laude');
    expect(honorsFor(CALDER, 3.2, true)).toBeNull();
    expect(honorsFor(CALDER, 4, false)).toBeNull();
    expect(honorsFor(CALDER, 4, true, false)).toBeNull();
  });

  it('describes the actual graduate', () => {
    const g = graduationOf(finished(3.7))!;
    expect(g.name).toBe('Jordan Reyes');
    expect(en(g.institution.name)).toBe('Calder University');
    expect(en(g.degree)).toBe('Bachelor of Science');
    expect(en(g.major)).toBe('Computer Science');
    expect(g.honors?.id).toBe('magna-cum-laude');
    expect(g.standing).toBe('honors');
    expect(g.story.map(en)).toContain('Not bad.');
  });

  it('ignores a single strong semester', () => {
    const s = finished(3.0);
    s.terms = [{ label: 'x', gpa: 4 }];
    expect(graduationOf(s)!.honors).toBeNull();
  });

  it('covers struggling, unemployed and unfinished outcomes', () => {
    expect(graduationOf(finished(2.2, 'unemployed'))!.standing).toBe('struggled');
    expect(en(graduationOf(finished(3.1, 'unemployed'))!.employment)).toMatch(/Unemployed/);
    const failed = graduationOf(finished(1.8, 'unemployed'))!;
    expect(failed.graduated).toBe(false);
    expect(failed.honors).toBeNull();
  });

  it('maps every major to a degree', () => {
    for (const major of MAJORS) expect(CALDER.degrees[major.id], major.id).toBeTruthy();
    expect(en(degreeFor(CALDER, 'history'))).toBe('Bachelor of Arts');
    expect(en(degreeFor(CALDER, 'biology'))).toBe('Bachelor of Science');
  });

  it('covers honors bands, dates, and career outcomes', () => {
    const summa = graduationOf(finished(3.8))!;
    const cum = graduationOf(finished(3.4))!;
    const plain = graduationOf(finished(3.2))!;
    const hired = graduationOf(finished(3.1, 'employed'))!;
    const searching = graduationOf(finished(3.1, 'unemployed'))!;
    expect(summa.honors?.id).toBe('summa-cum-laude');
    expect(cum.honors?.id).toBe('cum-laude');
    expect(plain.honors).toBeNull();
    expect(plain.graduated).toBe(true);
    expect(summa.date).toEqual([summa.classOf, 5, 16]);
    expect(summa.name).toBe('Jordan Reyes');
    expect(en(hired.employment)).toMatch(/Employed/);
    expect(en(searching.employment)).toMatch(/Unemployed/);
    expect(hired.story.map(en).join(' ')).toMatch(/job/);
    expect(searching.story.map(en).join(' ')).toMatch(/job hunt/);
  });
});

describe('Romance boundaries', () => {
  it('stays between adults and never targets a mentor', () => {
    const state = startGame({ ...rollLife(4), pace: 'classic' });
    const interest = state.world.npcs['cast:interest'];
    const mentor = Object.values(state.world.npcs).find((npc) => npc.cast === 'mentor');
    expect(interest).toBeTruthy();
    expect(romanceOpen(state, interest)).toBe(true);
    expect(romanceOpen(state, mentor)).toBe(false);
    interest!.age = 17;
    expect(romanceOpen(state, interest)).toBe(false);
    interest!.age = 18;
    state.time.age = 17;
    expect(romanceOpen(state, interest)).toBe(false);
    expect(canStart(state, 'romance')).toBe(true);
    state.pace = 'weekly';
    expect(canStart(state, 'romance')).toBe(true);
  });
});

describe('Background registry', () => {
  it('has a painting for every location', () => {
    expect(new Set(BACKDROPS.map((b) => b.location)).size).toBe(15);
  });

  it('picks by context and avoids repeats', () => {
    const reg: Backdrop[] = [
      { id: 'a', src: 'a', location: 'quad' },
      { id: 'b', src: 'b', location: 'quad' },
      { id: 'snow', src: 's', location: 'quad', seasons: ['winter'] },
      { id: 'exam', src: 'e', location: 'lecture', events: ['daily-exam'] },
      { id: 'hall', src: 'h', location: 'lecture' },
    ];
    const ctx = { location: 'quad' as const, season: 'fall' as const, weather: 'clear' as const, seed: 4 };
    const first = pickBackdrop(ctx, undefined, reg);
    expect(pickBackdrop(ctx, first.id, reg).id).not.toBe(first.id);
    expect(pickBackdrop({ ...ctx, season: 'winter' }, undefined, reg).id).toBe('snow');
    expect(pickBackdrop({ ...ctx, location: 'lecture', event: 'daily-exam' }, undefined, reg).id).toBe('exam');
  });
});
