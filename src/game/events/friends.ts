import { RECONCILE_DELAY_BEATS, RECONCILE_MIN_AFFECTION } from '../friendship';
import { dollars } from '../text';
import { hasTrait } from '../traits';
import type { LocationId } from '../types';
import { ev, say, who } from './helpers';
import type { Choice, GameEvent } from './types';

const homeLocation = (s: { housing: { kind: string } }): LocationId => (s.housing.kind === 'apartment' ? 'apartment' : 'dorm');

/** Friendship and roommate events added for the final project. */
export const friendEvents: GameEvent[] = [
  ev({
    id: 'roommate-conflict',
    title: 'Roommate Conflict',
    weight: 4,
    once: true,
    categories: ['housing', 'social'],
    focuses: ['life', 'midterm'],
    years: [1, 2],
    requires: [{ path: 'cast.roommate.affection', op: '<', value: 20 }],
    image: '/art/events/roommate-conflict.webp',
    location: homeLocation,
    weather: 'night',
    narration: (s) => {
      const room = who(s, 'roommate');
      return `It is 1 a.m., and ${room.name} is on a video call at full volume for the third night this week. The sink holds a tower of dishes that neither of you will admit to starting.\n\nYou have a 9 a.m. class. ${room.p.cap} has headphones. ${room.p.cap} is not wearing them.`;
    },
    speaker: (s) => {
      const room = who(s, 'roommate');
      return { name: room.name, line: 'Sorry, sorry. Five more minutes, I swear.', portrait: room.person.portrait };
    },
    choices: (s) => {
      const room = who(s, 'roommate');
      const choices: Choice[] = [
        say('talk', 'Talk it out tomorrow', `You wait until you are both awake and say it plainly: the calls, the dishes, the 9 a.m. class. ${room.name} is embarrassed, then relieved. You agree on quiet hours and a dish rule. It holds better than either of you expected.`, {
          effects: { stress: -3, happiness: 2 },
          rel: [{ who: 'roommate', affection: 10, trust: 8, memory: 'You set quiet hours together.' }],
          memory: `You and ${room.name} talked through the late-night calls.`,
          tone: 'warm',
          highlight: true,
        }),
        say('mediate', s.housing.kind === 'dorm' ? 'Ask the RA to mediate' : 'Call a formal house meeting', `A neutral third party, a printed agreement, and two signatures. The noise stops. So does the easy part of living together. ${room.name} is polite now, carefully.`, {
          effects: { stress: -2 },
          rel: [{ who: 'roommate', affection: -4, trust: 2, memory: 'You brought in a mediator.' }],
          tone: 'serious',
        }),
        say('note', 'Leave a passive-aggressive note', `You write "Some of us have class :)" and tape it to the bathroom mirror. The smiley face does a lot of work. ${room.name} reads it, says nothing, and starts leaving the dishes on purpose.`, {
          effects: { stress: 2, happiness: -1 },
          rel: [{ who: 'roommate', affection: -10, trust: -8, memory: 'The note on the mirror.' }],
          memory: 'You and your roommate started a cold war over a note.',
          tone: 'funny',
        }),
      ];
      if (hasTrait(s, 'introverted')) {
        choices.push(
          say('headphones', 'Put on noise-canceling headphones and let it go', 'You build your own quiet instead of negotiating for it. It works, mostly. You sleep. You also notice you have stopped talking to each other at all.', {
            effects: { stress: -3 },
            rel: [{ who: 'roommate', affection: -2 }],
            tone: 'serious',
          }, { detail: 'Introverted: a quieter way out.' }),
        );
      }
      return choices;
    },
  }),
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
  ev({
    id: 'friend-support',
    title: 'Unexpected Support from a Friend',
    weight: 5,
    categories: ['warm', 'social'],
    focuses: ['life', 'midterm', 'finals'],
    requires: [
      { path: 'cast.friend.status', op: '==', value: 'active' },
      { path: 'cast.friend.affection', op: '>=', value: 40 },
      { path: 'cast.friend.trust', op: '>=', value: 25 },
      { anyOf: [
        { path: 'stats.stress', op: '>=', value: 70 },
        { path: 'money', op: '<', value: 150 },
      ] },
      { path: 'flags.friendSupportYear', op: '!=', value: { ref: 'time.year' } },
    ],
    image: '/art/events/friend-support.webp',
    location: 'dining',
    narration: (s) => {
      const friend = who(s, 'friend');
      const broke = s.money < 150;
      return broke
        ? `${friend.name} has noticed that you keep "not being hungry" at dinner. Tonight ${friend.p.sub} slides a tray across the table and a folded envelope with it.\n\n"Rent money is a stupid thing to be proud about," ${friend.p.sub} says. "Pay me back whenever."`
        : `${friend.name} has noticed that you have stopped finishing sentences. Tonight ${friend.p.sub} shows up with takeout, sits down, and announces that the two of you are doing nothing for an hour.\n\n"You look like you're carrying a piano," ${friend.p.sub} says.`;
    },
    choices: (s) => {
      const friend = who(s, 'friend');
      const year = s.time.year;
      const broke = s.money < 150;
      return [
        say('accept', 'Accept the help', broke
          ? `You take the envelope. It is $200 and a note that says "no interest, obviously." The relief is so sharp it embarrasses you. You thank ${friend.name} twice.`
          : `You let the hour happen. You eat, you laugh at something stupid, and by the end the weight is smaller. ${friend.name} does not make it a big deal, which is the best part.`, {
          effects: broke ? { money: 200, happiness: 3 } : { stress: -12, happiness: 4 },
          flags: { friendSupportYear: year },
          rel: [{ who: 'friend', affection: 4, memory: broke ? 'They lent you money without making it weird.' : 'They sat with you when you were overwhelmed.' }],
          memory: `${friend.name} showed up when you needed it.`,
          tone: 'warm',
          highlight: true,
        }, { detail: broke ? `${dollars(200)}, no strings.` : undefined }),
        say('decline', 'Thank them, but say you are fine', `You say you are okay, and ${friend.name} lets you pretend. ${friend.p.cap} leaves the offer open. You both know where it is.`, {
          flags: { friendSupportYear: year },
          tone: 'serious',
        }),
        say('refuse', 'Tell them you do not need their pity', `It comes out harder than you meant. ${friend.name} goes quiet, picks up the tray, and says "okay." The help was real. So was the insult.`, {
          effects: { stress: 2 },
          flags: { friendSupportYear: year },
          rel: [{ who: 'friend', affection: -6, memory: 'You turned their help into an argument.' }],
          tone: 'brutal',
        }),
      ];
    },
  }),
];

