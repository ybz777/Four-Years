import { describe, expect, it } from 'vitest';
import { rollLife } from '../src/game/create';
import { startGame } from '../src/game/engine';
import { migrate } from '../src/game/save';
import { playerLines, sendMessage, threadFor, tickPhone } from '../src/game/npc/phone';
import type { Npc } from '../src/game/npc/types';
import { restoreRng } from '../src/game/rng';
import { en } from '../src/i18n/text';
import type { GameState } from '../src/game/types';

function person(state: GameState, patch: Partial<Npc> & { id: string; name: string }): Npc {
  const base = Object.values(state.world.npcs)[0]!;
  const npc: Npc = {
    ...structuredClone(base),
    ...patch,
    personality: { ...base.personality, reliability: 95, sociability: 80, empathy: 70, ...(patch.personality ?? {}) },
    bond: { affection: 55, trust: 40, contact: true, phone: true, lastContact: 0, slights: 0, ...(patch.bond ?? {}) },
    routine: { nightOwl: 20, free: ['wed', 'fri', 'sat-day', 'sun-day'], job: false, ...(patch.routine ?? {}) },
    mood: patch.mood ?? 10,
    memories: [],
    gone: false,
  };
  state.world.npcs[npc.id] = npc;
  threadFor(state, npc.id);
  return npc;
}

function settle(state: GameState, rng: ReturnType<typeof restoreRng>): void {
  for (let i = 0; i < 3; i += 1) {
    const pending = state.phone.threads.some((thread) => thread.messages.some((msg) => msg.from === 'player' && msg.status === 'waiting'));
    if (!pending) return;
    state.weeksLived += 1;
    tickPhone(state, rng, true);
  }
}

function replies(state: GameState, id: string): string[] {
  const thread = state.phone.threads.find((item) => item.members[0] === id)!;
  return thread.messages.filter((msg) => msg.from === 'npc').map((msg) => en(msg.text));
}

describe('Phone messaging', () => {
  it('one contact can hold a multi-message conversation that survives a reload', () => {
    const state = startGame({ ...rollLife(7), pace: 'weekly' });
    const npc = person(state, { id: 'npc:test', name: 'Riley Chen', voice: 'warm', mood: 12 });
    const rng = restoreRng(3);

    const options = playerLines(state, npc.id).map((line) => line.id);
    expect(options).toContain('hi');
    expect(options).toContain('hang');
    expect(options).not.toContain('sorry');

    sendMessage(state, npc.id, 'hi', rng);
    settle(state, rng);
    const afterHi = replies(state, npc.id);
    expect(afterHi.length).toBeGreaterThan(0);

    sendMessage(state, npc.id, 'hang', rng);
    settle(state, rng);
    sendMessage(state, npc.id, 'check', rng);
    settle(state, rng);
    const thread = state.phone.threads.find((item) => item.members[0] === npc.id)!;
    const playerTexts = thread.messages.filter((msg) => msg.from === 'player').map((msg) => en(msg.text));
    expect(playerTexts).toEqual(['Hey, how are you?', 'Want to hang out this week?', 'You doing okay?']);
    const npcTexts = replies(state, npc.id);
    expect(new Set(npcTexts).size).toBeGreaterThan(1);
    expect(npcTexts.some((line) => line !== afterHi[0])).toBe(true);

    const saved = migrate(JSON.parse(JSON.stringify(state)));
    expect('error' in saved).toBe(false);
    if ('error' in saved) return;
    const again = saved.state.phone.threads.find((item) => item.members[0] === npc.id)!;
    expect(again.messages.map((msg) => en(msg.text))).toEqual(thread.messages.map((msg) => en(msg.text)));

    sendMessage(saved.state, npc.id, 'later', restoreRng(4));
    settle(saved.state, restoreRng(4));
    const continued = saved.state.phone.threads.find((item) => item.members[0] === npc.id)!;
    expect(continued.messages.length).toBeGreaterThan(thread.messages.length);
    expect(en(continued.messages.find((msg) => msg.ask === 'later')!.text)).toBe('Can’t talk now, later?');
  });

  it('a cold reply and a tired reply are not the same line', () => {
    const state = startGame({ ...rollLife(8), pace: 'weekly' });
    const warm = person(state, { id: 'npc:warm', name: 'Mina Shah', voice: 'warm', mood: 15, bond: { affection: 60, trust: 40, contact: true, phone: true, lastContact: 0, slights: 0 } });
    const cold = person(state, { id: 'npc:cold', name: 'Owen Park', voice: 'warm', mood: 15, bond: { affection: -20, trust: 10, contact: true, phone: true, lastContact: 0, slights: 3 } });
    const tired = person(state, { id: 'npc:tired', name: 'Jules Adeyemi', voice: 'warm', mood: -30, bond: { affection: 60, trust: 40, contact: true, phone: true, lastContact: 0, slights: 0 } });
    sendMessage(state, warm.id, 'hi', restoreRng(11));
    sendMessage(state, cold.id, 'hi', restoreRng(11));
    sendMessage(state, tired.id, 'hi', restoreRng(11));
    settle(state, restoreRng(11));
    settle(state, restoreRng(12));
    settle(state, restoreRng(13));
    const warmLine = replies(state, warm.id)[0];
    const coldLine = replies(state, cold.id)[0];
    const tiredLine = replies(state, tired.id)[0];
    expect(warmLine).toBeTruthy();
    expect(coldLine).toBeTruthy();
    expect(tiredLine).toBeTruthy();
    expect(coldLine).not.toBe(warmLine);
    expect(tiredLine).not.toBe(warmLine);
  });

  it('a delayed reply arrives on a later week, and silence is recorded', () => {
    const state = startGame({ ...rollLife(9), pace: 'weekly' });
    const npc = person(state, {
      id: 'npc:slow',
      name: 'Sam Ortiz',
      voice: 'dry',
      mood: -30,
      personality: { introversion: 40, confidence: 40, ambition: 40, impulsiveness: 40, sociability: 40, humor: 40, competitiveness: 40, empathy: 40, reliability: 20, risk: 40 },
      bond: { affection: -10, trust: 5, contact: true, phone: true, lastContact: 0, slights: 4 },
    });
    const thread = state.phone.threads.find((item) => item.members[0] === npc.id)!;
    // Force a waiting message and a silent one, independent of the random delay.
    thread.messages.push({ id: 900, from: 'player', text: 'Hey, how are you?', week: state.weeksLived, read: true, ask: 'hi', replyAt: 1, status: 'waiting' });
    const before = thread.messages.length;
    state.weeksLived += 1;
    tickPhone(state, restoreRng(2), true);
    expect(thread.messages.length).toBeGreaterThan(before);
    expect(thread.messages.some((msg) => msg.from === 'npc')).toBe(true);

    thread.messages.push({ id: 901, from: 'player', text: 'You doing okay?', week: state.weeksLived, read: true, ask: 'check', replyAt: null, status: 'silent' });
    state.weeksLived += 2;
    tickPhone(state, restoreRng(2), true);
    expect(npc.memories.some((memory) => memory.kind === 'ignored')).toBe(true);
  });
});
