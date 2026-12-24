import { RECONCILE_DELAY_BEATS, RECONCILE_MIN_AFFECTION } from '../friendship';
import { dollars } from '../text';
import { hasTrait } from '../traits';
import type { LocationId } from '../types';
import { ev, say, who } from './helpers';
import type { Choice, GameEvent } from './types';

import { t } from '../../i18n/text';
const homeLocation = (s: { housing: { kind: string } }): LocationId => (s.housing.kind === 'apartment' ? 'apartment' : 'dorm');

/** Friendship and roommate events added for the final project. */
export const friendEvents: GameEvent[] = [
  ev({
    id: 'roommate-conflict',
    title: t('Roommate Conflict'),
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
      return t`It is 1 a.m., and ${room.name} is on a video call at full volume for the third night this week. The sink holds a tower of dishes that neither of you will admit to starting.\n\nYou have a 9 a.m. class. ${room.p.cap} has headphones. ${room.p.cap} is not wearing them.`;
    },
    speaker: (s) => {
      const room = who(s, 'roommate');
      return { name: room.name, line: t('Sorry, sorry. Five more minutes, I swear.'), portrait: room.person.portrait };
    },
    choices: (s) => {
      const room = who(s, 'roommate');
      const choices: Choice[] = [
        say('talk', t('Talk it out tomorrow'), t`You wait until you are both awake and say it plainly: the calls, the dishes, the 9 a.m. class. ${room.name} is embarrassed, then relieved. You agree on quiet hours and a dish rule. It holds better than either of you expected.`, {
          effects: { stress: -3, happiness: 2 },
          rel: [{ who: 'roommate', affection: 10, trust: 8, memory: t('You set quiet hours together.') }],
          memory: t`You and ${room.name} talked through the late-night calls.`,
          tone: 'warm',
          highlight: true,
        }),
        say('mediate', s.housing.kind === 'dorm' ? t('Ask the RA to mediate') : t('Call a formal house meeting'), t`A neutral third party, a printed agreement, and two signatures. The noise stops. So does the easy part of living together. ${room.name} is polite now, carefully.`, {
          effects: { stress: -2 },
          rel: [{ who: 'roommate', affection: -4, trust: 2, memory: t('You brought in a mediator.') }],
          tone: 'serious',
        }),
        say('note', t('Leave a passive-aggressive note'), t`You write "Some of us have class :)" and tape it to the bathroom mirror. The smiley face does a lot of work. ${room.name} reads it, says nothing, and starts leaving the dishes on purpose.`, {
          effects: { stress: 2, happiness: -1 },
          rel: [{ who: 'roommate', affection: -10, trust: -8, memory: t('The note on the mirror.') }],
          memory: t('You and your roommate started a cold war over a note.'),
          tone: 'funny',
        }),
      ];
      if (hasTrait(s, 'introverted')) {
        choices.push(
          say('headphones', t('Put on noise-canceling headphones and let it go'), t('You build your own quiet instead of negotiating for it. It works, mostly. You sleep. You also notice you have stopped talking to each other at all.'), {
            effects: { stress: -3 },
            rel: [{ who: 'roommate', affection: -2 }],
            tone: 'serious',
          }, { detail: t('Introverted: a quieter way out.') }),
        );
      }
      return choices;
    },
  }),
  ev({
    id: 'friend-crashout',
    title: t("Friend's Crashout"),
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
      return t`At 2:14 a.m., ${friend.name} texts: "are you up." Then four more messages arrive, faster than you can read them. A failed exam, a call from home, a week without real sleep. ${friend.p.cap} has been holding it together all term, and tonight it gave way.\n\nYou also have an exam in the morning.`;
    },
    choices: (s) => {
      const friend = who(s, 'friend');
      return [
        say('support', t`Go over and stay with ${friend.name}`, t`You show up with water and a phone charger and do not try to fix anything. You stay until ${friend.p.sub} falls asleep mid-sentence. You walk into your exam tired, and you do not regret it.`, {
          effects: { energy: -8, termScore: -3, stress: 2 },
          rel: [{ who: 'friend', affection: 10, trust: 8, memory: t('You came over at 2 a.m. and stayed.') }],
          memory: t`You stayed with ${friend.name} through a bad night.`,
          tone: 'warm',
          highlight: true,
        }),
        say('avoid', t('Reply in the morning'), t`You turn the phone face down and tell yourself you will handle it tomorrow. In the morning you send a careful paragraph. ${friend.name} answers "it's fine," which it is not.`, {
          effects: { stress: 2 },
          rel: [{ who: 'friend', affection: -6, trust: -6, memory: t('You waited until morning.') }],
          tone: 'serious',
        }),
        say('negative', t('Tell them to pull it together'), t`You type "everyone's stressed, you'll be fine" and hit send before you can soften it. The typing bubble appears, disappears, and does not come back.`, {
          effects: { stress: 1 },
          rel: [{ who: 'friend', affection: -18, trust: -12, memory: t('You told them to pull it together.') }],
          memory: t`You brushed off ${friend.name} on the worst night of the term.`,
          tone: 'brutal',
          highlight: true,
        }, { serious: true }),
      ];
    },
  }),
  ev({
    id: 'friendship-conflict',
    title: t('Friendship Conflict'),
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
      return t`${friend.name} asked to meet, which ${friend.p.sub} never does. ${friend.p.cap} does not touch the coffee.\n\n"I keep showing up for you," ${friend.p.sub} says, "and I can't tell if you'd notice if I stopped."`;
    },
    speaker: (s) => {
      const friend = who(s, 'friend');
      return { name: friend.name, line: t('I just need to know if this is still a friendship.'), portrait: friend.person.portrait };
    },
    choices: (s) => {
      const friend = who(s, 'friend');
      const year = s.time.year;
      const defend = hasTrait(s, 'impulsive') ? -14 : -10;
      return [
        say('apologize', t('Apologize and mean it'), t`You do not explain your schedule. You say you are sorry, and then you ask what ${friend.p.sub} needs. The conversation is awkward and long. You leave with a plan to actually call each other.`, {
          effects: { stress: -2, happiness: 2 },
          flags: { friendConflictYear: year },
          rel: [{ who: 'friend', affection: 8, trust: 6, memory: t('You apologized without excuses.') }],
          memory: t`You and ${friend.name} worked through a real argument.`,
          tone: 'warm',
          highlight: true,
        }),
        say('defend', t('Defend yourself'), t`You list everything you have been dealing with. All of it is true, and none of it is what ${friend.p.sub} asked. ${friend.name} nods slowly and says ${friend.p.sub} has to go.`, {
          effects: { stress: 4, happiness: -2 },
          flags: { friendConflictYear: year },
          rel: [{ who: 'friend', affection: defend, memory: t('You defended yourself instead of listening.') }],
          tone: 'serious',
        }, { detail: hasTrait(s, 'impulsive') ? t('Impulsive: this will come out sharper than you mean it.') : undefined }),
        say('cut-off', t('Cut them off'), t`"Then maybe it isn't," you say. ${friend.name} stares at you, picks up ${friend.p.pos} coat, and leaves the coffee on the table. You do not follow. By the evening, ${friend.p.sub} has left the group chat.`, {
          effects: { stress: 6, happiness: -6 },
          flags: { friendConflictYear: year },
          rel: [{ who: 'friend', affection: -35, trust: -20, memory: t('You ended the friendship.') }],
          friendship: 'end',
          memory: t`You ended your friendship with ${friend.name}.`,
          tone: 'brutal',
          highlight: true,
        }, { serious: true, detail: t('This ends the friendship.') }),
      ];
    },
  }),
  ev({
    id: 'friend-reconcile',
    title: t('Reconciliation'),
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
      return t`You have not spoken to ${friend.name} in months. Then a message arrives: "I walked past our old spot today. Can we talk? No pressure."\n\nYou read it three times. The quad looks exactly the way it did when you were friends.`;
    },
    choices: (s) => {
      const friend = who(s, 'friend');
      return [
        say('reconnect', t('Meet and try again'), t`You meet on the steps. Neither of you has a speech ready, which helps. You both apologize for different things. It is not the same as before, but it is a start, and ${friend.name} is back in your phone.`, {
          effects: { happiness: 6, stress: -4 },
          friendship: 'restore',
          memory: t`You and ${friend.name} reconciled.`,
          tone: 'warm',
          highlight: true,
        }),
        say('decline', t('Let it stay over'), t`You write back kindly and say no. Some endings are worth keeping. You put the phone away, and the friendship stays where you left it.`, {
          effects: { stress: -1 },
          memory: t`You chose not to reconcile with ${friend.name}.`,
          tone: 'serious',
        }),
      ];
    },
  }),
  ev({
    id: 'friend-support',
    title: t('Unexpected Support from a Friend'),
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
        ? t`${friend.name} has noticed that you keep "not being hungry" at dinner. Tonight ${friend.p.sub} slides a tray across the table and a folded envelope with it.\n\n"Rent money is a stupid thing to be proud about," ${friend.p.sub} says. "Pay me back whenever."`
        : t`${friend.name} has noticed that you have stopped finishing sentences. Tonight ${friend.p.sub} shows up with takeout, sits down, and announces that the two of you are doing nothing for an hour.\n\n"You look like you're carrying a piano," ${friend.p.sub} says.`;
    },
    choices: (s) => {
      const friend = who(s, 'friend');
      const year = s.time.year;
      const broke = s.money < 150;
      return [
        say('accept', t('Accept the help'), broke
          ? t`You take the envelope. It is $200 and a note that says "no interest, obviously." The relief is so sharp it embarrasses you. You thank ${friend.name} twice.`
          : t`You let the hour happen. You eat, you laugh at something stupid, and by the end the weight is smaller. ${friend.name} does not make it a big deal, which is the best part.`, {
          effects: broke ? { money: 200, happiness: 3 } : { stress: -12, happiness: 4 },
          flags: { friendSupportYear: year },
          rel: [{ who: 'friend', affection: 4, memory: broke ? t('They lent you money without making it weird.') : t('They sat with you when you were overwhelmed.') }],
          memory: t`${friend.name} showed up when you needed it.`,
          tone: 'warm',
          highlight: true,
        }, { detail: broke ? t`${dollars(200)}, no strings.` : undefined }),
        say('decline', t('Thank them, but say you are fine'), t`You say you are okay, and ${friend.name} lets you pretend. ${friend.p.cap} leaves the offer open. You both know where it is.`, {
          flags: { friendSupportYear: year },
          tone: 'serious',
        }),
        say('refuse', t('Tell them you do not need their pity'), t`It comes out harder than you meant. ${friend.name} goes quiet, picks up the tray, and says "okay." The help was real. So was the insult.`, {
          effects: { stress: 2 },
          flags: { friendSupportYear: year },
          rel: [{ who: 'friend', affection: -6, memory: t('You turned their help into an argument.') }],
          tone: 'brutal',
        }),
      ];
    },
  }),
];

