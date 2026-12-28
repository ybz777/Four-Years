import { t } from '../../i18n/text';
import { npcFirst } from '../npc/generate';
import type { Npc } from '../npc/types';
import { clamp, type Rng } from '../rng';
import { hasTrait } from '../traits';
import type { GameState } from '../types';
import { num, runOf, type ChainDef, type ChainStep } from './chains';
import { opt, out, says, scene, warmth } from './kit';
import { sceneNpc } from './state';

export const romance = {
  run: (s: GameState) => runOf(s, 'romance'),
  go: (to: string, data: Record<string, string | number> = {}, delay = 1, npc?: string): ChainStep => ({ chain: 'romance', to, data, delay, ...(npc ? { npc } : {}) }),
  end: (outcome: string): ChainStep => ({ chain: 'romance', end: outcome }),
};

/** Romance stays between adults, and never with a professor. */
export function romanceOpen(state: GameState, npc: Npc | undefined): npc is Npc {
  if (!npc || npc.gone || npc.cast === 'mentor') return false;
  if (state.time.age < 18 || npc.age < 18) return false;
  if (state.stage === 'dating' || state.stage === 'serious') return false;
  return true;
}

function interestOf(state: GameState): Npc {
  const id = romance.run(state).npc ?? state.daily?.scene?.npc;
  return (id && state.world.npcs[id]) || state.world.npcs['cast:interest'] || sceneNpc(state);
}

/** How a romantic overture lands. Personality, trust, and mood all matter; charm is not a guarantee. */
export function overture(state: GameState, npc: Npc, rng: Rng, push = 0): boolean {
  const p = npc.personality;
  let chance = warmth(npc) + push;
  chance += (p.confidence - 50) / 400;
  chance -= Math.max(0, p.introversion - 55) / 280;
  if (npc.bond.trust < 0) chance -= 0.12;
  if (npc.bond.slights > 0) chance -= 0.1;
  if (hasTrait(state, 'charming')) chance += 0.06;
  if (hasTrait(state, 'anxious')) chance -= 0.04;
  if (hasTrait(state, 'blunt') && p.empathy < 45) chance -= 0.08;
  if (npc.goals.includes('love')) chance += 0.05;
  return rng.chance(clamp(chance, 0.08, 0.86));
}

const notice = scene('romance-notice', t('Still thinking about them'), ['dating'], 'lecture', {
  followUp: true,
  odds: () => 0,
  narration: (s) => t`${interestOf(s).name} is in the hallway again. The conversation from class has not quite left your head.`,
  speaker: (s) => says(interestOf(s), t('You look like you survived that lecture. Barely.')),
  choices: (s) => {
    const npc = interestOf(s);
    const name = npcFirst(npc);
    return [
      opt('talk', t('Stop and talk'), ({ state, rng }) => overture(state, npc, rng, 0.05)
        ? out(t`You talk longer than either of you planned. ${name} remembers a detail you mentioned once.`, { happiness: 3, social: 2 }, { bond: { npc: npc.id, affection: 4, trust: 2, memory: t('You stopped to talk after class.') }, chain: romance.go('ask', { warm: 1 }, 1, npc.id) })
        : out(t('The conversation is friendly and short. Whatever you hoped for does not quite catch.'), { social: 1 }, { bond: { npc: npc.id, affection: 1 }, chain: romance.end('friendly') })),
      opt('wave', t('Wave and keep walking'), () => out(t('You wave. It is safer, and a little disappointing.'), { stress: -1 }, { chain: romance.end('hesitated') })),
    ];
  },
});

const ask = scene('romance-ask', t('Asking them out'), ['dating'], 'cafe', {
  followUp: true,
  odds: () => 0,
  narration: (s) => t`You keep almost asking ${npcFirst(interestOf(s))} to do something that is not homework.`,
  choices: (s) => {
    const npc = interestOf(s);
    const name = npcFirst(npc);
    return [
      opt('ask', t('Ask them out'), ({ state, rng }) => {
        const ready = npc.bond.affection >= 8 || num(romance.run(state), 'warm') > 0;
        if (!ready || !overture(state, npc, rng, ready ? 0.08 : -0.15)) {
          return out(t`${name} is kind about it, and still says no. The no is clear.`, { happiness: -3, stress: 2 }, { bond: { npc: npc.id, affection: -1, memory: t('They turned down a date.') }, chain: romance.end('declined') });
        }
        return out(t`${name} says yes, then immediately worries about what to wear. So do you.`, { happiness: 4, stress: 1 }, { bond: { npc: npc.id, affection: 3, trust: 1 }, chain: romance.go('date', {}, 1, npc.id) }, { stage: 'talking' });
      }),
      opt('friend', t('Keep it friendly'), () => out(t('You decide not to turn this into a question. The friendship stays easy.'), { social: 1 }, { chain: romance.end('friends') })),
    ];
  },
});

const date = scene('romance-date', t('The date'), ['dating'], 'cafe', {
  followUp: true,
  odds: () => 0,
  narration: (s) => t`You meet ${npcFirst(interestOf(s))} somewhere with too many other people and one free table.`,
  choices: (s) => {
    const npc = interestOf(s);
    const name = npcFirst(npc);
    return [
      opt('honest', t('Be honest about being nervous'), ({ state, rng }) => overture(state, npc, rng, 0.1)
        ? out(t`You say you are nervous. ${name} laughs, relieved. The evening gets easier.`, { happiness: 5, stress: -2, money: -12 }, { bond: { npc: npc.id, affection: 6, trust: 4, memory: t('The date got honest.') }, chain: romance.go('after', { close: 1 }, 1, npc.id) }, { stage: 'dating' })
        : out(t('Honesty helps, but the evening never quite finds its rhythm. You part kindly.'), { happiness: 1, money: -10 }, { bond: { npc: npc.id, affection: 1 }, chain: romance.end('almost') })),
      opt('perform', t('Try to impress them'), ({ rng }) => rng.chance(0.35)
        ? out(t('The performance works for an hour. Then you both get tired of it.'), { happiness: 1, money: -16 }, { chain: romance.go('after', {}, 1, npc.id) }, { stage: 'talking' })
        : out(t('You talk about your plans until the date feels like an interview. They check the time.'), { happiness: -2, stress: 2, money: -14 }, { bond: { npc: npc.id, affection: -3, trust: -1 }, chain: romance.end('flopped') })),
      opt('leave', t('Leave early'), () => out(t('You leave before dessert. Neither of you pretends it went well.'), { happiness: -2 }, { chain: romance.end('left') })),
    ];
  },
});

const after = scene('romance-after', t('After the date'), ['dating'], 'street', {
  followUp: true,
  odds: () => 0,
  narration: (s) => num(romance.run(s), 'close')
    ? t`A few days later, ${npcFirst(interestOf(s))} texts first. The question is whether this is becoming something.`
    : t`${npcFirst(interestOf(s))} has been polite and a little distant since the date.`,
  choices: (s) => {
    const npc = interestOf(s);
    const name = npcFirst(npc);
    const close = num(romance.run(s), 'close') > 0;
    return [
      opt('continue', t('Say you want to keep seeing them'), ({ state, rng }) => close && overture(state, npc, rng, 0.05)
        ? out(t`${name} says they were hoping you would say that.`, { happiness: 5 }, { bond: { npc: npc.id, affection: 5, trust: 3 }, chain: romance.go('friction', {}, 2, npc.id) }, { stage: 'dating', memory: t`You and ${name} started seeing each other.`, tone: 'warm' })
        : out(t`${name} likes you, and is not ready for more. You leave it there.` , { happiness: -1 }, { chain: romance.end('not-ready') })),
      opt('slow', t('Let it stay undefined'), () => out(t('You agree to see each other without naming it. That can be sweet, or it can be a problem later.'), { happiness: 1 }, { chain: romance.go('friction', { vague: 1 }, 2, npc.id) }, { stage: 'talking' })),
    ];
  },
});

const friction = scene('romance-friction', t('A misunderstanding'), ['dating'], 'street', {
  followUp: true,
  odds: () => 0,
  narration: (s) => {
    const name = npcFirst(interestOf(s));
    return num(romance.run(s), 'vague')
      ? t`${name} saw you laughing with someone else and has gone quiet. Nobody has said what they assumed.`
      : t`${name} says you have been somewhere else lately. They are not entirely wrong.`;
  },
  choices: (s) => {
    const npc = interestOf(s);
    return [
      opt('talk', t('Talk it through'), ({ state, rng }) => overture(state, npc, rng, npc.personality.empathy > 55 ? 0.12 : 0)
        ? out(t('You listen, then say what you actually meant. The evening ends tired and intact.'), { stress: -2, happiness: 2 }, { bond: { npc: npc.id, affection: 3, trust: 4, memory: t('You talked through a misunderstanding.') }, chain: romance.end('steady') }, { stage: state.stage === 'talking' ? 'dating' : state.stage })
        : out(t('The talk turns into a list of grievances. You both leave unfinished.'), { stress: 3, happiness: -2 }, { bond: { npc: npc.id, affection: -3, trust: -2 }, chain: romance.go('part', {}, 1, npc.id) })),
      opt('space', t('Give it a few days'), () => out(t('You give each other space. The silence is careful, not cruel.'), { stress: -1 }, { chain: romance.go('part', { space: 1 }, 1, npc.id) })),
      opt('jealous', t('Accuse them instead'), () => out(t('You turn it around on them. It feels sharp and then small.'), { happiness: -3, stress: 3 }, { bond: { npc: npc.id, affection: -6, trust: -4, slight: true }, chain: romance.go('part', {}, 1, npc.id) }), { wild: true }),
    ];
  },
});

const part = scene('romance-part', t('Where this leaves you'), ['dating'], 'cafe', {
  followUp: true,
  odds: () => 0,
  narration: (s) => t`You and ${npcFirst(interestOf(s))} meet once more, because leaving it unspoken feels worse.`,
  choices: (s) => {
    const npc = interestOf(s);
    const name = npcFirst(npc);
    return [
      opt('repair', t('Try to repair it'), ({ state, rng }) => num(romance.run(state), 'space') && overture(state, npc, rng, 0.04)
        ? out(t('The repair is slow. You both agree to be clearer next time.'), { happiness: 3, stress: -1 }, { bond: { npc: npc.id, affection: 4, trust: 3 }, chain: romance.end('reconciled') }, { stage: 'dating' })
        : out(t('You try. The trust is not there yet, and pushing makes it worse.'), { happiness: -2 }, { bond: { npc: npc.id, affection: -2 }, chain: romance.end('ended') }, { stage: 'ex' })),
      opt('friends', t('End it and stay friends'), ({ rng }) => rng.chance(0.55 + npc.personality.empathy / 400)
        ? out(t`You end it kindly. ${name} is hurt, and still willing to be in your life.`, { happiness: -3, stress: 2 }, { bond: { npc: npc.id, affection: -1, trust: 1, memory: t('You broke up and stayed friends.') }, chain: romance.end('friends-after') }, { stage: 'ex', memory: t`You and ${name} broke up and stayed friends.`, tone: 'serious' })
        : out(t('You offer friendship. They need distance more than that.'), { happiness: -4 }, { bond: { npc: npc.id, affection: -4 }, chain: romance.end('ended') }, { stage: 'ex' })),
      opt('end', t('End it'), () => out(t('You end it. The campus is suddenly full of couples, which feels personal and is not.'), { happiness: -5, stress: 3 }, { bond: { npc: npc.id, affection: -3 }, chain: romance.end('ended') }, { stage: 'ex' })),
    ];
  },
});

export const romanceChain: ChainDef = {
  id: 'romance',
  group: 'romance',
  entry: ['notice', 'ask', 'after', 'friction', 'part'],
  cooldown: 10,
  maxSteps: 6,
  blocked: (s) => (s.time.age < 18 ? 'too-young' : null),
  stages: {
    notice: { event: notice, next: ['ask'], needsNpc: true },
    ask: { event: ask, next: ['date'], needsNpc: true },
    date: { event: date, next: ['after'], needsNpc: true },
    after: { event: after, next: ['friction'], needsNpc: true },
    friction: {
      event: friction,
      next: ['part'],
      blocked: (s) => (s.stage === 'dating' || s.stage === 'serious' || s.stage === 'talking' || s.stage === 'ex' ? null : 'not-together'),
    },
    part: { event: part },
  },
};
