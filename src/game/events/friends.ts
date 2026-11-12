import { RECONCILE_DELAY_BEATS, RECONCILE_MIN_AFFECTION } from '../friendship';
import { hasTrait } from '../traits';
import type { LocationId } from '../types';
import { ev, say, who } from './helpers';
import type { GameEvent } from './types';

const homeLocation = (s: { housing: { kind: string } }): LocationId => (s.housing.kind === 'apartment' ? 'apartment' : 'dorm');

/** Friendship events added for the final project. */
export const friendEvents: GameEvent[] = [
  ev({
    id: 'friend-crashout',
    title: "Friend's Crashout",
    weight: 4,
    once: true,
    categories: ['social', 'health'],
    focuses: ['midterm', 'finals'],
    years: [2, 3, 4],
    requires: [
      { path: 'cast.friend.status', op: '==', value: 'active' },
      { path: 'cast.friend.affection', op: '>=', value: 20 },
    ],
    image: '/art/events/friend-crashout.webp',
    location: homeLocation,
    weather: 'night',
    narration: (s) => {
      const friend = who(s, 'friend');
      return `At 2:14 a.m., ${friend.name} texts: "are you up." Then four more messages arrive, faster than you can read them. A failed exam, a call from home, a week without real sleep. ${friend.p.cap} has been holding it together all term, and tonight it gave way.\n\nYou also have an exam in the morning.`;
    },
    choices: (s) => {
      const friend = who(s, 'friend');
      return [
        say('support', `Go over and stay with ${friend.name}`, `You show up with water and a phone charger and do not try to fix anything. You stay until ${friend.p.sub} falls asleep mid-sentence. You walk into your exam tired, and you do not regret it.`, {
          effects: { energy: -8, termScore: -3, stress: 2 },
          rel: [{ who: 'friend', affection: 10, trust: 8, memory: 'You came over at 2 a.m. and stayed.' }],
          memory: `You stayed with ${friend.name} through a bad night.`,
          tone: 'warm',
          highlight: true,
        }),
        say('avoid', 'Reply in the morning', `You turn the phone face down and tell yourself you will handle it tomorrow. In the morning you send a careful paragraph. ${friend.name} answers "it's fine," which it is not.`, {
          effects: { stress: 2 },
          rel: [{ who: 'friend', affection: -6, trust: -6, memory: 'You waited until morning.' }],
          tone: 'serious',
        }),
        say('negative', 'Tell them to pull it together', `You type "everyone's stressed, you'll be fine" and hit send before you can soften it. The typing bubble appears, disappears, and does not come back.`, {
          effects: { stress: 1 },
          rel: [{ who: 'friend', affection: -18, trust: -12, memory: 'You told them to pull it together.' }],
          memory: `You brushed off ${friend.name} on the worst night of the term.`,
          tone: 'brutal',
          highlight: true,
        }, { serious: true }),
      ];
    },
  }),
  ev({
    id: 'friendship-conflict',
    title: 'Friendship Conflict',
    weight: 5,
    categories: ['social'],
    focuses: ['life', 'midterm'],
    requires: [
      { path: 'cast.friend.status', op: '==', value: 'active' },
      { path: 'cast.friend.trust', op: '<=', value: 10 },
      { path: 'flags.friendConflictYear', op: '!=', value: { ref: 'time.year' } },
    ],
    image: '/art/events/friendship-conflict.webp',
    location: 'cafe',
    weather: 'overcast',
    narration: (s) => {
      const friend = who(s, 'friend');
      return `${friend.name} asked to meet, which ${friend.p.sub} never does. ${friend.p.cap} does not touch the coffee.\n\n"I keep showing up for you," ${friend.p.sub} says, "and I can't tell if you'd notice if I stopped."`;
    },
    speaker: (s) => {
      const friend = who(s, 'friend');
      return { name: friend.name, line: 'I just need to know if this is still a friendship.', portrait: friend.person.portrait };
    },
    choices: (s) => {
      const friend = who(s, 'friend');
      const year = s.time.year;
      const defend = hasTrait(s, 'impulsive') ? -14 : -10;
      return [
        say('apologize', 'Apologize and mean it', `You do not explain your schedule. You say you are sorry, and then you ask what ${friend.p.sub} needs. The conversation is awkward and long. You leave with a plan to actually call each other.`, {
          effects: { stress: -2, happiness: 2 },
          flags: { friendConflictYear: year },
          rel: [{ who: 'friend', affection: 8, trust: 6, memory: 'You apologized without excuses.' }],
          memory: `You and ${friend.name} worked through a real argument.`,
          tone: 'warm',
          highlight: true,
        }),
        say('defend', 'Defend yourself', `You list everything you have been dealing with. All of it is true, and none of it is what ${friend.p.sub} asked. ${friend.name} nods slowly and says ${friend.p.sub} has to go.`, {
          effects: { stress: 4, happiness: -2 },
          flags: { friendConflictYear: year },
          rel: [{ who: 'friend', affection: defend, memory: 'You defended yourself instead of listening.' }],
          tone: 'serious',
        }, { detail: hasTrait(s, 'impulsive') ? 'Impulsive: this will come out sharper than you mean it.' : undefined }),
        say('cut-off', 'Cut them off', `"Then maybe it isn't," you say. ${friend.name} stares at you, picks up ${friend.p.pos} coat, and leaves the coffee on the table. You do not follow. By the evening, ${friend.p.sub} has left the group chat.`, {
          effects: { stress: 6, happiness: -6 },
          flags: { friendConflictYear: year },
          rel: [{ who: 'friend', affection: -35, trust: -20, memory: 'You ended the friendship.' }],
          friendship: 'end',
          memory: `You ended your friendship with ${friend.name}.`,
          tone: 'brutal',
          highlight: true,
        }, { serious: true, detail: 'This ends the friendship.' }),
      ];
    },
  }),
  ev({
    id: 'friend-reconcile',
    title: 'Reconciliation',
    weight: 5,
    once: true,
    categories: ['social', 'warm'],
    focuses: ['life', 'midterm'],
    requires: [
      { path: 'cast.friend.status', op: '==', value: 'ended' },
      { path: 'cast.friend.affection', op: '>', value: RECONCILE_MIN_AFFECTION },
      { path: 'beatIndex', op: '>=', value: { ref: 'flags.friendEndedBeat', add: RECONCILE_DELAY_BEATS } },
    ],
    image: '/art/events/friend-reconcile.webp',
    location: 'quad',
    weather: 'golden',
    narration: (s) => {
      const friend = who(s, 'friend');
      return `You have not spoken to ${friend.name} in months. Then a message arrives: "I walked past our old spot today. Can we talk? No pressure."\n\nYou read it three times. The quad looks exactly the way it did when you were friends.`;
    },
    choices: (s) => {
      const friend = who(s, 'friend');
      return [
        say('reconnect', 'Meet and try again', `You meet on the steps. Neither of you has a speech ready, which helps. You both apologize for different things. It is not the same as before, but it is a start, and ${friend.name} is back in your phone.`, {
          effects: { happiness: 6, stress: -4 },
          friendship: 'restore',
          memory: `You and ${friend.name} reconciled.`,
          tone: 'warm',
          highlight: true,
        }),
        say('decline', 'Let it stay over', `You write back kindly and say no. Some endings are worth keeping. You put the phone away, and the friendship stays where you left it.`, {
          effects: { stress: -1 },
          memory: `You chose not to reconcile with ${friend.name}.`,
          tone: 'serious',
        }),
      ];
    },
  }),
];

