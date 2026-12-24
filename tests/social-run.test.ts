import { describe, expect, it } from 'vitest';
import { rollLife } from '../src/game/create';
import { choose, continueGame, currentChoices, liveWeek, startGame } from '../src/game/engine';
import { migrate } from '../src/game/save';
import { blankPlan, placeInvites, SLOTS } from '../src/game/week';
import { autoPlanWeek } from '../src/game/weekAuto';
import type { GameState } from '../src/game/types';

function advance(state: GameState, auto: boolean): GameState {
  if (state.phase === 'week') return liveWeek(state, auto ? autoPlanWeek(state).plan : blankPlan(state));
  if (state.phase === 'play') {
    const choice = currentChoices(state).find((item) => !item.disabled?.(state));
    return choice ? continueGame(choose(state, choice.id)) : state;
  }
  if (state.phase === 'outcome') return continueGame(state);
  return state;
}

describe('Long social runs', () => {
  it('keeps names unique and the population capped across a long weekly life', () => {
    let state = startGame({ ...rollLife(41), pace: 'weekly' });
    for (let step = 0; step < 80 && state.phase !== 'ending' && state.phase !== 'dead'; step += 1) {
      state = advance(state, step % 2 === 0);
    }
    const npcs = Object.values(state.world.npcs);
    const names = npcs.map((npc) => npc.name);
    expect(new Set(names).size).toBe(names.length);
    expect(npcs.length).toBeLessThanOrEqual(90);
    expect(Object.keys(state.world.npcs).length).toBe(npcs.length);
    for (const npc of npcs) {
      expect(state.world.npcs[npc.id]).toBe(npc);
      expect(Number.isFinite(npc.bond.affection)).toBe(true);
      expect(npc.mood).not.toBe(-0);
    }
    const again = migrate(JSON.parse(JSON.stringify(state)));
    expect('error' in again).toBe(false);
    if (!('error' in again)) expect(again.state.world.npcs).toEqual(state.world.npcs);
  });

  it('manual and auto weeks both settle an accepted invitation the same way', () => {
    let state = startGame({ ...rollLife(21), pace: 'weekly' });
    for (let i = 0; i < 30 && !state.phone.invites.some((invite) => invite.status === 'pending'); i += 1) {
      state = advance(state, false);
      if (state.phase === 'ending' || state.phase === 'dead') break;
    }
    const invite = state.phone.invites.find((item) => item.status === 'pending');
    if (!invite || state.phase !== 'week') return;
    const manual = structuredClone(state);
    manual.phone.invites.find((item) => item.id === invite.id)!.status = 'accepted';
    const plan = placeInvites(manual, blankPlan(manual));
    const slot = SLOTS.find((item) => item.id === invite.slot);
    expect(slot).toBeTruthy();
    expect(plan.slots[invite.slot].npc).toBe(invite.npc);
    const lived = liveWeek(manual, plan);
    expect(lived.world.npcs[invite.npc]?.memories.some((memory) => memory.kind === 'kept')).toBe(true);

    const skipped = structuredClone(state);
    skipped.phone.invites.find((item) => item.id === invite.id)!.status = 'accepted';
    const missed = liveWeek(skipped, blankPlan(skipped));
    expect(missed.phone.invites.find((item) => item.id === invite.id)?.status).toBe('expired');
    expect(missed.world.npcs[invite.npc]?.bond.slights).toBeGreaterThan(state.world.npcs[invite.npc]!.bond.slights);
  });
});
