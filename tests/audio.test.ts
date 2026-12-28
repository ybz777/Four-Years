import { readdirSync, readFileSync, statSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { allAudioUrls, AMBIENCE, MUSIC, SFX, type SfxId } from '../src/audio/catalog';
import { AudioDirector, GRADUATION_SOUNDS, phoneSound } from '../src/audio/director';
import { buildEnding } from '../src/game/finale';
import { audio } from '../src/audio/manager';
import { ambienceFor, AUDIO_EVENTS, choiceEventFor, enterEventFor, musicFor, outcomeSound, peekOutcome } from '../src/audio/registry';
import { AUDIO_DEFAULTS, parseAudioSettings } from '../src/audio/settings';
import { autoChoice } from '../src/game/auto';
import { rollLife } from '../src/game/create';
import { DAILY_EVENTS } from '../src/game/daily/events';
import { choose, continueGame, currentChoices, getEvent, startGame } from '../src/game/engine';
import { EVENTS } from '../src/game/events';
import { threadFor } from '../src/game/npc/phone';
import { meetSomeone } from '../src/game/npc/world';
import { restoreRng } from '../src/game/rng';
import type { GameState } from '../src/game/types';
import { firstSafeChoice, mustChoose } from './helpers';

function firstDaily(seed: number): GameState {
  const state = startGame({ ...rollLife(seed), pace: 'life' });
  return continueGame(mustChoose(state, firstSafeChoice(state)));
}

function stage(state: GameState, id: string, npc?: string): GameState {
  const next = structuredClone(state);
  next.currentEventId = id;
  next.daily!.scene = { variant: 0, span: 1, carried: [], ...(npc ? { npc } : {}) };
  const location = getEvent(id).location;
  next.sceneLocation = typeof location === 'function' ? location(next) : location;
  return next;
}

function sound(state: GameState, id: string) {
  const choice = currentChoices(state).find((c) => c.id === id)!;
  return outcomeSound(state, mustChoose(state, id), choice);
}

afterEach(() => vi.restoreAllMocks());

describe('Audio catalog', () => {
  it('ships every catalogued file and nothing else', () => {
    const urls = allAudioUrls().map((u) => u.replace(/^.*audio\//, ''));
    const files = ['music', 'ambience', 'voice', 'sfx'].flatMap((dir) => readdirSync(`public/audio/${dir}`).map((f) => `${dir}/${f}`));
    expect([...urls].sort()).toEqual(files.sort());
    for (const file of files) {
      const path = `public/audio/${file}`;
      expect(statSync(path).size, file).toBeGreaterThan(1000);
      expect(readFileSync(path).subarray(0, 4).toString(), file).toBe('OggS');
    }
  });

  it('credits every shipped file', () => {
    const credits = readFileSync('AUDIO_CREDITS.md', 'utf8');
    for (const url of allAudioUrls()) expect(credits, url).toContain(`\`${url.replace(/^.*audio\//, '')}\``);
  });

  it('gives every mood several tracks', () => {
    for (const [mood, tracks] of Object.entries(MUSIC)) expect(tracks.length, mood).toBeGreaterThanOrEqual(2);
    for (const id of Object.values(AUDIO_EVENTS)) if (id) expect(SFX[id]).toBeDefined();
  });
});

describe('Audio settings', () => {
  it('reads older settings and fills in the new buses', () => {
    const s = parseAudioSettings(JSON.stringify({ volume: 0.4, muted: false, music: 0.2, sfx: 2 }));
    expect(s.volume).toBe(0.4);
    expect(s.music).toBe(0.2);
    expect(s.sfx).toBe(1);
    expect(s.ambience).toBe(AUDIO_DEFAULTS.ambience);
    expect(s.mute).toEqual(AUDIO_DEFAULTS.mute);
    expect(parseAudioSettings('{oops')).toEqual(AUDIO_DEFAULTS);
  });
});

describe('Audio registry', () => {
  it('matches music and ambience to the scene', () => {
    const base = firstDaily(4);
    const npc = meetSomeone(base, restoreRng(5), 'class', true)!;
    expect(musicFor(stage(base, 'daily-exam'))).toBe('study');
    expect(ambienceFor(stage(base, 'daily-exam'))[0]!.id).toBe('library');
    expect(musicFor(stage(base, 'daily-party-night', npc.id))).toBe('party');
    expect(ambienceFor(stage(base, 'daily-party-night', npc.id))[0]!.id).toBe('party');
    expect(musicFor(stage(base, 'daily-burnout'))).toBe('emotional');
    const rainy = stage(base, 'daily-exam');
    rainy.sceneWeather = 'rain';
    expect(ambienceFor(rainy).map((m) => m.id)).toEqual(['library', 'rain']);
    const going = mustChoose(stage(base, 'daily-party', npc.id), 'go');
    expect(musicFor(going)).toBe('party');
  });

  it('gives choices and outcomes fitting sounds', () => {
    const base = firstDaily(4);
    const npc = meetSomeone(base, restoreRng(5), 'class', true)!;
    expect(sound(stage(base, 'daily-assignment'), 'early').lead).toBe('typing');
    expect(sound(stage(base, 'daily-assignment'), 'lastminute').lead).toBe('typing-fast');
    expect(sound(stage(base, 'daily-late'), 'skip').lead).toBe('absence');
    expect(sound(stage(base, 'daily-late'), 'rush').lead).toBe('footsteps');
    expect(sound(stage(base, 'daily-text', npc.id), 'read').lead).toBeNull();
    const exam = sound(stage(base, 'daily-exam'), 'sleep');
    expect(exam.reveal).toBe('grade-reveal');
    expect(['grade-good', 'grade-bad', 'cheer', 'comic-fail']).toContain(exam.sting);
    expect(sound(stage(base, 'daily-party', npc.id), 'go').lead).toBe('party-in');
  });

  it('reads outcomes without changing the game', () => {
    const state = firstDaily(9);
    const copy = structuredClone(state);
    const choice = currentChoices(state)[0]!;
    expect(peekOutcome(state, choice)?.text).toBe(choose(state, choice.id).outcome?.text);
    expect(state).toEqual(copy);
  });

  it('uses every effect across the game', () => {
    const base = firstDaily(12);
    const npc = meetSomeone(base, restoreRng(5), 'class', true)!;
    const used = new Set<SfxId>(['click', 'choice', 'menu-open', 'menu-close', 'notify', 'message-in', 'message-out', 'call', 'call-out']);
    for (const event of [...DAILY_EVENTS, ...EVENTS]) {
      const s = stage(base, event.id, npc.id);
      const enter = AUDIO_EVENTS[enterEventFor(s)];
      if (enter) used.add(enter);
      for (const choice of event.choices(s)) {
        if (choice.disabled?.(s)) continue;
        for (let seed = 1; seed <= 6; seed += 1) {
          s.rng = seed * 7919;
          s.daily!.rng = seed * 104729;
          const after = choose(s, choice.id);
          if (after === s) continue;
          const o = outcomeSound(s, after, choice);
          for (const id of [o.lead, o.reveal, o.sting]) if (id) used.add(id);
          const outcome = peekOutcome(s, choice);
          if (outcome) expect(choiceEventFor(event, choice, outcome) in AUDIO_EVENTS).toBe(true);
        }
      }
    }
    const ceremony = stage(base, 'ceremony');
    used.add(AUDIO_EVENTS[enterEventFor(ceremony)]!);
    const c = currentChoices(ceremony)[0]!;
    used.add(outcomeSound(ceremony, mustChoose(ceremony, c.id), c).sting!);
    for (const id of GRADUATION_SOUNDS) used.add(id);
    const missing = (Object.keys(SFX) as SfxId[]).filter((id) => !used.has(id));
    expect(missing).toEqual([]);
  });

  it('varies music and ambience over a playthrough', () => {
    let state = startGame({ ...rollLife(21), pace: 'life' });
    const moods = new Set<string>();
    const places = new Set<string>();
    for (let i = 0; i < 400 && state.phase !== 'ending' && state.phase !== 'dead'; i += 1) {
      moods.add(musicFor(state));
      for (const m of ambienceFor(state)) places.add(m.id);
      state = state.phase === 'outcome' ? continueGame(state) : choose(state, autoChoice(state) ?? firstSafeChoice(state));
    }
    expect(moods.size).toBeGreaterThanOrEqual(5);
    expect(places.size).toBeGreaterThanOrEqual(5);
    for (const p of places) expect(AMBIENCE).toContain(p);
  });
});

describe('Audio director', () => {
  function spy() {
    const played: string[] = [];
    vi.spyOn(audio, 'sfx').mockImplementation((id) => void played.push(id));
    vi.spyOn(audio, 'voice').mockImplementation((id) => void played.push(`voice:${id}`));
    vi.spyOn(audio, 'later').mockImplementation((_ms, fn) => fn());
    vi.spyOn(audio, 'setMood').mockImplementation(() => undefined);
    vi.spyOn(audio, 'setAmbience').mockImplementation(() => undefined);
    vi.spyOn(audio, 'resumeMusic').mockImplementation(() => undefined);
    vi.spyOn(audio, 'cancelPending').mockImplementation(() => undefined);
    return played;
  }

  it('stays quiet on load and plays each entrance once', () => {
    const played = spy();
    const director = new AudioDirector();
    const base = firstDaily(4);
    const exam = stage(base, 'daily-exam');
    director.sync(exam);
    expect(played).toEqual([]);
    const next = stage(base, 'daily-assignment');
    next.weeksLived += 1;
    director.sync(next);
    expect(played).toEqual(['paper']);
    director.sync(structuredClone(next));
    expect(played).toEqual(['paper']);
  });

  it('plays the choice, the action and the result in order', () => {
    const played = spy();
    const director = new AudioDirector();
    const s = stage(firstDaily(4), 'daily-exam');
    const choice = currentChoices(s).find((c) => c.id === 'sleep')!;
    director.choice(s, mustChoose(s, 'sleep'), choice);
    expect(played.slice(0, 3)).toEqual(['choice', 'writing', 'grade-reveal']);
    expect(played[3]).toMatch(/^(grade-(good|bad)|cheer|comic-fail)$/);
  });

  it('plays the choice sound at once and the result later', () => {
    const played = spy();
    const waiting: (() => void)[] = [];
    vi.spyOn(audio, 'later').mockImplementation((_ms, fn) => void waiting.push(fn));
    const s = stage(firstDaily(4), 'daily-exam');
    const choice = currentChoices(s).find((c) => c.id === 'cram')!;
    new AudioDirector().choice(s, mustChoose(s, 'cram'), choice);
    expect(played).toEqual(['choice', 'study-rush']);
    waiting.forEach((fn) => fn());
    expect(played[2]).toBe('grade-reveal');
  });

  it('celebrates graduation with the ending cue and applause', () => {
    const played = spy();
    const director = new AudioDirector();
    const s = firstDaily(4);
    director.sync(s);
    const end = structuredClone(s);
    end.outlook = { score: 120, market: 'open', graduated: true, offer: null, grad: null };
    end.ending = buildEnding(end, restoreRng(1), { kind: 'employed' });
    end.phase = 'ending';
    director.sync(end);
    expect(played).toEqual([...GRADUATION_SOUNDS]);
  });

  it('sounds new phone messages and respects notification settings', () => {
    const before = firstDaily(4);
    const after = structuredClone(before);
    threadFor(after, 'n1').messages.push({ id: after.phone.next++, from: 'npc', text: 'hey', week: after.weeksLived, read: false });
    expect(phoneSound(before, after, 'all')).toBe('message-in');
    expect(phoneSound(before, after, 'off')).toBeNull();
    expect(phoneSound(before, after, 'important')).toBeNull();
    expect(phoneSound(before, before, 'all')).toBeNull();
  });
});
