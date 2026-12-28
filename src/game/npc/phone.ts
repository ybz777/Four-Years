import { firstName } from '../names';
import { clamp, type Rng } from '../rng';
import type { GameState, SlotId } from '../types';
import { t } from '../../i18n/text';
import { npcFirst } from './generate';
import type { Npc, Voice } from './types';
import { changeBond, contacts, remember, revealFact, tiesOf, npcFree } from './world';

export type MessageFrom = 'npc' | 'player';

export interface ChatMessage {
  id: number;
  from: MessageFrom;
  /** Marked or plain text. */
  text: string;
  week: number;
  /** Player messages: when the NPC will reply (week), or null if they will not. */
  replyAt?: number | null;
  read: boolean;
  /** Which player line this message was, so a later reply can answer it. */
  ask?: string;
  /** Player message: waiting on a reply, already answered, or left unanswered. */
  status?: 'waiting' | 'replied' | 'silent';
}

export interface Thread {
  id: string;
  /** NPC ids. One member = direct chat. */
  members: string[];
  title?: string;
  messages: ChatMessage[];
  unread: number;
  /** A reply the player still owes. */
  awaiting: boolean;
}

export type CallOutcome = 'answered' | 'missed' | 'declined' | 'busy' | 'no-answer';

export interface CallRecord {
  id: number;
  npc: string;
  week: number;
  outgoing: boolean;
  outcome: CallOutcome;
  /** Marked text of what was said, for answered calls. */
  text?: string;
}

export type InviteStatus = 'pending' | 'accepted' | 'declined' | 'expired';

export interface Invite {
  id: number;
  npc: string;
  week: number;
  slot: SlotId;
  what: string;
  status: InviteStatus;
}

export interface Post {
  id: number;
  author: string;
  week: number;
  text: string;
  likes: number;
  liked: boolean;
  replies: number;
}

export interface Notice {
  id: number;
  week: number;
  kind: 'message' | 'call' | 'invite' | 'social' | 'system';
  text: string;
  read: boolean;
  important: boolean;
  /** Thread, npc, or invite id for navigation. */
  ref?: string;
}

export interface PhoneState {
  threads: Thread[];
  calls: CallRecord[];
  invites: Invite[];
  feed: Post[];
  notices: Notice[];
  next: number;
  /** Calls made this week (each costs an evening's energy). */
  callsThisWeek: number;
  /** Incoming call ringing now. */
  ringing: string | null;
}

export function emptyPhone(): PhoneState {
  return { threads: [], calls: [], invites: [], feed: [], notices: [], next: 1, callsThisWeek: 0, ringing: null };
}

const THREAD_CAP = 40;
const MESSAGE_CAP = 30;
const FEED_CAP = 40;
const NOTICE_CAP = 40;
const CALL_CAP = 40;

function id(state: GameState): number {
  return state.phone.next++;
}

export function notify(state: GameState, kind: Notice['kind'], text: string, important: boolean, ref?: string): void {
  state.phone.notices.push({ id: id(state), week: state.weeksLived, kind, text, read: false, important, ...(ref ? { ref } : {}) });
  if (state.phone.notices.length > NOTICE_CAP) state.phone.notices.splice(0, state.phone.notices.length - NOTICE_CAP);
}

export function threadFor(state: GameState, npcId: string): Thread {
  let thread = state.phone.threads.find((th) => th.members.length === 1 && th.members[0] === npcId);
  if (!thread) {
    thread = { id: `t:${npcId}`, members: [npcId], messages: [], unread: 0, awaiting: false };
    state.phone.threads.push(thread);
    if (state.phone.threads.length > THREAD_CAP) {
      const stale = state.phone.threads.findIndex((th) => th.id !== thread!.id && !th.awaiting);
      if (stale >= 0) state.phone.threads.splice(stale, 1);
    }
  }
  return thread;
}

function push(state: GameState, thread: Thread, from: MessageFrom, text: string): ChatMessage {
  const msg: ChatMessage = { id: id(state), from, text, week: state.weeksLived, read: from === 'player' };
  thread.messages.push(msg);
  if (thread.messages.length > MESSAGE_CAP) thread.messages.splice(0, thread.messages.length - MESSAGE_CAP);
  if (from === 'npc') {
    thread.unread += 1;
    thread.awaiting = true;
  } else {
    thread.awaiting = false;
  }
  // Most recent thread first.
  const idx = state.phone.threads.indexOf(thread);
  if (idx > 0) {
    state.phone.threads.splice(idx, 1);
    state.phone.threads.unshift(thread);
  }
  return msg;
}

// ---- Voice pools -----------------------------------------------------------------------

type Pool = Record<Voice, string[]>;

const OPENERS: Pool = {
  upbeat: [t('heyyy are you free later??'), t('ok so. plans. you in?'), t('guess who just aced nothing. me. anyway hi')],
  dry: [t('you alive'), t('status check'), t('the library has betrayed me. how are you')],
  warm: [t('hey, just checking in. how’s the week treating you?'), t('thinking about you. hope you’re eating real food.'), t('hi! no agenda, just saying hello.')],
  anxious: [t('hey sorry if this is random but are you ok?'), t('hi!! sorry, is now a bad time'), t('did I do something? you seem busy. sorry')],
  formal: [t('Hello. I hope the term is going well.'), t('Good afternoon. Do you have a moment this week?'), t('Hi. A quick question when you have time.')],
  blunt: [t('you free or not'), t('need a second opinion'), t('are we hanging out this week')],
  goofy: [t('EMERGENCY. not really. but also yes'), t('rate my life choices 1-10'), t('i have made a spreadsheet of snacks. thoughts')],
};

const BUSY: Pool = {
  upbeat: [t('ugh can’t, swamped. rain check??'), t('so slammed. miss you tho')],
  dry: [t('can’t. buried.'), t('not this week.')],
  warm: [t('I wish I could. This week is a lot. Soon, ok?'), t('Can’t tonight, I’m sorry.')],
  anxious: [t('I can’t, sorry, I really can’t this week'), t('sorry sorry I’m behind on everything')],
  formal: [t('Unfortunately I am unavailable this week.'), t('I cannot make that time.')],
  blunt: [t('no'), t('can’t')],
  goofy: [t('my calendar is a crime scene. later!'), t('cannot. the chaos demands me')],
};

const INVITES: Record<string, string[]> = {
  coffee: [t('coffee sometime this week?'), t('want to grab coffee?')],
  study: [t('study together? I cannot face this alone'), t('library later?')],
  party: [t('there’s a thing friday. come'), t('party tonight, you should come')],
  food: [t('dinner? I’m sick of dining hall food'), t('late night food run?')],
  walk: [t('walk around campus? I need air'), t('want to get out for a bit?')],
};

function pick(rng: Rng, lines: string[]): string {
  return rng.pick(lines);
}

function voiced(npc: Npc, pools: Pool, rng: Rng): string {
  return pick(rng, pools[npc.voice]);
}

/** How many weeks until this NPC answers, from reliability, mood, relationship and how busy they are. */
function replyDelay(npc: Npc, rng: Rng): number | null {
  const reliability = npc.personality.reliability;
  const busy = npc.routine.job || npc.routine.free.length <= 2 ? 0.08 : 0;
  const ghost = (100 - reliability) / 220 + (npc.bond.affection < 0 ? 0.25 : 0) + npc.bond.slights * 0.05 - npc.mood / 400 + busy;
  if (rng.chance(clamp(ghost, 0.02, 0.65))) return null;
  if (npc.mood < -20 && rng.chance(0.45)) return rng.int(1, 2);
  if (reliability > 70 || npc.bond.affection > 50) return rng.chance(0.7) ? 0 : 1;
  return rng.int(0, 2);
}

type Tone = 'close' | 'cool' | 'plain';

function toneOf(npc: Npc): Tone {
  if (npc.bond.affection < 0 || npc.bond.slights >= 2) return 'cool';
  if (npc.bond.affection >= 35) return 'close';
  return 'plain';
}

function lastNpcText(thread: Thread): string | null {
  for (let i = thread.messages.length - 1; i >= 0; i -= 1) {
    if (thread.messages[i]!.from === 'npc') return thread.messages[i]!.text;
  }
  return null;
}

function pickFresh(rng: Rng, lines: string[], avoid: string | null): string {
  const fresh = avoid ? lines.filter((line) => line !== avoid) : lines;
  return rng.pick(fresh.length ? fresh : lines);
}

const HI: Record<Tone, Pool> = {
  close: {
    upbeat: [t('honestly pretty good!! you??'), t('better now that you texted. what’s up')],
    dry: [t('alive. you?'), t('fine. talk.')],
    warm: [t('I’m okay. really glad you asked.'), t('a little tired, but better. how are you?')],
    anxious: [t('okay!! I think. are you okay?'), t('hi, yeah, I’m alright. you?')],
    formal: [t('I am well, thank you. And you?'), t('Doing fine. I hope you are too.')],
    blunt: [t('fine. you?'), t('busy, but fine.')],
    goofy: [t('surviving on snacks and spite. you?'), t('10/10 would text again. how are you')],
  },
  plain: {
    upbeat: [t('pretty good! what’s up'), t('hey! doing ok')],
    dry: [t('fine'), t('here. what’s up')],
    warm: [t('I’m alright, thanks for asking.'), t('Doing okay. How about you?')],
    anxious: [t('um, okay I think?'), t('hi, yeah I’m fine')],
    formal: [t('I am well. Thank you for asking.'), t('Fine, thank you.')],
    blunt: [t('fine'), t('ok')],
    goofy: [t('chaotic but upright'), t('alive, somehow')],
  },
  cool: {
    upbeat: [t('hey. I’m ok.'), t('fine, I guess')],
    dry: [t('fine.'), t('here.')],
    warm: [t('I’m alright. Just been busy.'), t('Okay. Thanks.')],
    anxious: [t('I’m fine. did I do something?'), t('okay… hi')],
    formal: [t('I am fine.'), t('Well enough.')],
    blunt: [t('fine'), t('what')],
    goofy: [t('still here, unfortunately for my sleep'), t('ok I guess')],
  },
};

const FOLLOW: Pool = {
  upbeat: [t('yeah! what’s going on'), t('lol hi again. I’m around')],
  dry: [t('still here'), t('go on')],
  warm: [t('I’m here. What’s on your mind?'), t('Of course. Tell me.')],
  anxious: [t('yes?? I’m here'), t('okay, I’m listening')],
  formal: [t('Yes. I am listening.'), t('Go ahead.')],
  blunt: [t('what'), t('yeah')],
  goofy: [t('the sequel!! go on'), t('part two. I’m ready')],
};

const SORRY_OK: Pool = {
  upbeat: [t('it’s ok!! just text next time'), t('we’re good. don’t vanish again tho')],
  dry: [t('fine. noted.'), t('ok. we’re fine.')],
  warm: [t('Thank you for saying that. We’re okay.'), t('I appreciate it. Really.')],
  anxious: [t('oh thank god. I thought you were mad'), t('it’s ok!! I was worried')],
  formal: [t('Thank you. We can leave it there.'), t('Appreciated. No harm done.')],
  blunt: [t('ok. don’t do it again'), t('fine')],
  goofy: [t('apology accepted, with a tiny drumroll'), t('forgiven. barely. kidding. mostly')],
};

const SORRY_COLD: Pool = {
  upbeat: [t('ok. I’ll believe it if you actually show up'), t('sure. we’ll see')],
  dry: [t('sure'), t('noted')],
  warm: [t('I hear you. It still stung a little.'), t('Thanks. I’d like that to be true.')],
  anxious: [t('okay… I just didn’t know what I did'), t('alright. I’m still a little thrown')],
  formal: [t('Noted. I would prefer it not happen again.'), t('Understood.')],
  blunt: [t('whatever'), t('sure')],
  goofy: [t('hmm. the jury is eating snacks about it'), t('apology logged. trust loading')],
};

const CONGRATS: Pool = {
  upbeat: [t('omg thank you!!'), t('right?? I’m still smiling')],
  dry: [t('thanks'), t('yeah. that one was fine.')],
  warm: [t('That means a lot. Thank you.'), t('Thank you. I needed that.')],
  anxious: [t('really?? thank you, I wasn’t sure'), t('oh! thank you')],
  formal: [t('Thank you. That is kind.'), t('I appreciate that.')],
  blunt: [t('thanks'), t('yeah')],
  goofy: [t('I accept this award'), t('screenshotting this. thank you')],
};

const LATER: Pool = {
  upbeat: [t('ok!! later'), t('no worries, talk soon')],
  dry: [t('ok'), t('later')],
  warm: [t('Of course. Whenever you’re free.'), t('No rush.')],
  anxious: [t('ok!! no pressure'), t('sure, whenever')],
  formal: [t('Certainly. Another time.'), t('Of course.')],
  blunt: [t('fine'), t('later')],
  goofy: [t('the later will be legendary'), t('ok bye for now, hero')],
};

const AGAIN: Pool = {
  upbeat: [t('you already asked!! I’m still thinking'), t('lol yes I saw. give me a sec')],
  dry: [t('you asked. I saw.'), t('still deciding')],
  warm: [t('I know. I’m still figuring out the week.'), t('You asked already. I’ll answer properly.')],
  anxious: [t('sorry, I saw, I just haven’t decided'), t('I know I know, I’m thinking')],
  formal: [t('You asked already. I will answer.'), t('Noted. I have not forgotten.')],
  blunt: [t('you asked'), t('I heard you')],
  goofy: [t('the sequel to the question. still loading'), t('yes, the ask has been received by the council')],
};

const TIRED: Pool = {
  upbeat: [t('honestly kind of a rough week. but hi'), t('tired, not gonna lie')],
  dry: [t('tired'), t('not great. you asked.')],
  warm: [t('Honestly, not my best week. Thank you for asking.'), t('A bit worn down. I’m glad you texted.')],
  anxious: [t('not great, sorry, I don’t want to dump it on you'), t('kind of overwhelmed')],
  formal: [t('It has been a difficult week.'), t('I am tired, but managing.')],
  blunt: [t('bad week'), t('tired')],
  goofy: [t('my brain has left the building'), t('running on fumes and a granola bar')],
};

/** Lines the player can send right now, shaped by this conversation and the relationship. */
export function playerLines(state: GameState, npcId: string): { id: string; text: string }[] {
  const npc = state.world.npcs[npcId];
  const thread = state.phone.threads.find((th) => th.members.length === 1 && th.members[0] === npcId);
  const lines: { id: string; text: string }[] = [
    { id: 'hi', text: t('Hey, how are you?') },
    { id: 'hang', text: t('Want to hang out this week?') },
  ];
  if (npc && npc.bond.slights > 0) lines.push({ id: 'sorry', text: t('Sorry I went quiet.') });
  else lines.push({ id: 'later', text: t('Can’t talk now, later?') });
  if (state.phone.feed.some((post) => post.author === npcId)) lines.push({ id: 'congrats', text: t('Saw your post. Nice.') });
  if (thread?.messages.some((msg) => msg.from === 'npc')) lines.push({ id: 'answer', text: t('Yeah, I’m around. What’s up?') });
  if (npc && npc.bond.affection >= 30) lines.push({ id: 'check', text: t('You doing okay?') });
  return lines;
}

function lineText(state: GameState, npcId: string, lineId: string): string {
  return playerLines(state, npcId).find((line) => line.id === lineId)?.text
    ?? PLAYER_LINES.find((line) => line.id === lineId)?.text
    ?? PLAYER_LINES[0]!.text;
}

function composeReply(state: GameState, npc: Npc, thread: Thread, ask: string, rng: Rng): string {
  const tone = toneOf(npc);
  const avoid = lastNpcText(thread);
  const askedHang = thread.messages.filter((msg) => msg.from === 'player' && msg.ask === 'hang').length;
  if (ask === 'hang' && askedHang > 1) return pickFresh(rng, AGAIN[npc.voice], avoid);
  if (ask === 'hang') {
    const free = npc.routine.free.length > 0 && npc.mood > -25;
    const yes = free && rng.chance(clamp(0.35 + npc.bond.affection / 180 + npc.personality.sociability / 300 + npc.mood / 250, 0.08, 0.9));
    if (yes) {
      makeInvite(state, npc, rng);
      return pickFresh(rng, [t('yes! I’ll text you a time'), ...HI.close[npc.voice].slice(0, 1)], avoid);
    }
    return pickFresh(rng, BUSY[npc.voice], avoid);
  }
  if (ask === 'sorry') {
    if (npc.bond.slights > 0 || npc.personality.empathy > 55) return pickFresh(rng, SORRY_OK[npc.voice], avoid);
    return pickFresh(rng, SORRY_COLD[npc.voice], avoid);
  }
  if (ask === 'congrats') return pickFresh(rng, CONGRATS[npc.voice], avoid);
  if (ask === 'later') return pickFresh(rng, LATER[npc.voice], avoid);
  if (ask === 'answer') return pickFresh(rng, FOLLOW[npc.voice], avoid);
  if ((ask === 'hi' || ask === 'check') && npc.mood < -12) return pickFresh(rng, TIRED[npc.voice], avoid);
  return pickFresh(rng, HI[tone][npc.voice], avoid);
}

function applyReplyEffects(state: GameState, npc: Npc, ask: string, reply: string): void {
  if (ask === 'sorry' && npc.bond.slights > 0) {
    npc.bond.slights = Math.max(0, npc.bond.slights - 1);
    changeBond(state, npc, npc.personality.empathy > 50 ? 1.5 : 0.4, 1);
    remember(state, npc, 'favor', t`You apologized to ${npcFirst(npc)}.`);
  } else if (ask === 'hang' && reply !== '' && !BUSY[npc.voice].includes(reply) && !AGAIN[npc.voice].includes(reply)) {
    changeBond(state, npc, 1, 0.4);
  } else if (ask === 'hang') {
    npc.interest = clamp(npc.interest - 2, 0, 100);
  } else if (ask === 'congrats' || ask === 'check') {
    changeBond(state, npc, 0.6, 0.3);
  } else if (ask === 'hi' || ask === 'answer') {
    changeBond(state, npc, 0.3, 0.2);
  }
}

function deliverOne(state: GameState, thread: Thread, npc: Npc, msg: ChatMessage, rng: Rng): void {
  const ask = msg.ask ?? 'hi';
  const reply = composeReply(state, npc, thread, ask, rng);
  msg.replyAt = undefined;
  msg.status = 'replied';
  push(state, thread, 'npc', reply);
  applyReplyEffects(state, npc, ask, reply);
  if (rng.chance(0.35)) revealFact(state, npc, rng);
  notify(state, 'message', t`${npcFirst(npc)} replied.`, false, thread.id);
}

// ---- Player actions --------------------------------------------------------------------

export const PLAYER_LINES = [
  { id: 'hi', text: t('Hey, how are you?') },
  { id: 'hang', text: t('Want to hang out this week?') },
  { id: 'sorry', text: t('Sorry I went quiet.') },
  { id: 'congrats', text: t('Saw your post. Nice.') },
  { id: 'later', text: t('Can’t talk now, later?') },
] as const;

export function sendMessage(state: GameState, npcId: string, lineId: string, rng: Rng): void {
  const npc = state.world.npcs[npcId];
  if (!npc?.bond.phone || npc.gone) return;
  const thread = threadFor(state, npcId);
  // An earlier unanswered text is superseded by the new one, so the reply answers the latest ask.
  for (const old of thread.messages) {
    if (old.from === 'player' && old.status === 'waiting') {
      old.replyAt = undefined;
      old.status = 'silent';
    }
  }
  const msg = push(state, thread, 'player', lineText(state, npcId, lineId));
  msg.ask = lineId;
  const delay = replyDelay(npc, rng);
  msg.replyAt = delay;
  npc.bond.lastContact = state.weeksLived;
  if (delay === null) {
    msg.status = 'silent';
    return;
  }
  if (delay === 0) {
    deliverOne(state, thread, npc, msg, rng);
    return;
  }
  msg.status = 'waiting';
}

/** Answers a thread from a daily-life choice: the text is stored and the NPC owes nothing more. */
/** Delivers a message from an NPC into their thread. */
export function receiveInThread(state: GameState, npcId: string, text: string): void {
  const npc = state.world.npcs[npcId];
  if (!npc?.bond.phone || npc.gone) return;
  push(state, threadFor(state, npcId), 'npc', text);
}

export function replyInThread(state: GameState, npcId: string, lineId: string): void {
  const npc = state.world.npcs[npcId];
  if (!npc?.bond.phone || npc.gone) return;
  const thread = threadFor(state, npcId);
  const msg = push(state, thread, 'player', lineText(state, npcId, lineId));
  msg.ask = lineId;
  msg.status = 'replied';
  npc.bond.lastContact = state.weeksLived;
  markThreadRead(state, thread.id);
}

export function markThreadRead(state: GameState, threadId: string): void {
  const thread = state.phone.threads.find((th) => th.id === threadId);
  if (!thread) return;
  thread.unread = 0;
  for (const m of thread.messages) m.read = true;
}

export function unreadCount(state: GameState): number {
  return (state.phone?.threads ?? []).reduce((sum, th) => sum + th.unread, 0);
}

/** Places a call. Costs a little energy; the outcome depends on the NPC. */
export function callNpc(state: GameState, npcId: string, rng: Rng): CallRecord | null {
  const npc = state.world.npcs[npcId];
  if (!npc?.bond.phone || npc.gone) return null;
  const record: CallRecord = { id: id(state), npc: npcId, week: state.weeksLived, outgoing: true, outcome: 'no-answer' };
  if (state.pace !== 'classic') state.stats.energy = clamp(state.stats.energy - 3, 0, 100);
  state.phone.callsThisWeek += 1;
  const answerChance = clamp(0.35 + npc.personality.reliability / 250 + npc.bond.affection / 300 + npc.mood / 400 - (npc.routine.job ? 0.08 : 0), 0.08, 0.92);
  if (rng.chance(answerChance)) {
    record.outcome = 'answered';
    record.text = callLine(npc, rng);
    changeBond(state, npc, 1.5, 0.5);
    npc.away = 0;
    revealFact(state, npc, rng);
    if (state.pace !== 'classic') state.stats.happiness = clamp(state.stats.happiness + 1, 0, 100);
  } else if (rng.chance(0.45)) {
    record.outcome = 'busy';
  } else {
    record.outcome = 'no-answer';
  }
  npc.bond.lastContact = state.weeksLived;
  logCall(state, record);
  return record;
}

function callLine(npc: Npc, rng: Rng): string {
  const name = npcFirst(npc);
  const lines: Record<Voice, string[]> = {
    upbeat: [t`${name} picks up on the first ring and talks for twenty minutes about nothing and everything.`],
    dry: [t`${name} answers, says little, and somehow that helps.`],
    warm: [t`${name} asks how you really are, and waits for the answer.`],
    anxious: [t`${name} sounds relieved you called.`],
    formal: [t`${name} is brief and kind, and asks about your plans.`],
    blunt: [t`${name} gets to the point, then asks if you need anything.`],
    goofy: [t`${name} answers mid-laugh and puts you on speaker with someone who is also laughing.`],
  };
  return rng.pick(lines[npc.voice]);
}

function logCall(state: GameState, record: CallRecord): void {
  state.phone.calls.unshift(record);
  if (state.phone.calls.length > CALL_CAP) state.phone.calls.length = CALL_CAP;
}

export function answerCall(state: GameState, rng: Rng, mode: 'answer' | 'decline' | 'busy'): void {
  const npcId = state.phone.ringing;
  if (!npcId) return;
  const npc = state.world.npcs[npcId];
  state.phone.ringing = null;
  if (!npc) return;
  const record: CallRecord = { id: id(state), npc: npcId, week: state.weeksLived, outgoing: false, outcome: 'answered' };
  if (mode === 'answer') {
    record.text = callLine(npc, rng);
    changeBond(state, npc, 1.5, 0.5);
    npc.away = 0;
    if (state.pace !== 'classic') state.stats.energy = clamp(state.stats.energy - 2, 0, 100);
    revealFact(state, npc, rng);
  } else {
    record.outcome = mode === 'busy' ? 'busy' : 'declined';
    npc.bond.slights += 1;
    remember(state, npc, 'missed-call', t`You did not pick up when ${npcFirst(npc)} called.`);
    if (mode === 'busy') {
      const thread = threadFor(state, npcId);
      push(state, thread, 'player', t('Can’t talk, text me?'));
    }
  }
  logCall(state, record);
}

export function respondInvite(state: GameState, inviteId: number, accept: boolean): void {
  const invite = state.phone.invites.find((i) => i.id === inviteId);
  if (!invite || invite.status !== 'pending') return;
  const npc = state.world.npcs[invite.npc];
  invite.status = accept ? 'accepted' : 'declined';
  if (!npc) return;
  if (accept) {
    remember(state, npc, 'promise', t`You agreed to see ${npcFirst(npc)}.`, true);
    changeBond(state, npc, 1, 0.5);
  } else {
    npc.bond.slights += 1;
    changeBond(state, npc, npc.personality.empathy > 60 ? -1 : -2.5, -1);
    remember(state, npc, 'declined', t`You turned down ${npcFirst(npc)}.`);
    const thread = threadFor(state, npc.id);
    push(state, thread, 'npc', npc.personality.empathy > 55 ? t('no worries! another time') : BUSY[npc.voice][0]!);
    // They may not ask again soon.
    npc.interest = clamp(npc.interest - 8, 0, 100);
  }
}

export function likePost(state: GameState, postId: number): void {
  const post = state.phone.feed.find((p) => p.id === postId);
  if (!post || post.liked) return;
  post.liked = true;
  post.likes += 1;
  const npc = state.world.npcs[post.author];
  if (npc?.bond.contact) changeBond(state, npc, 0.3, 0);
}

// ---- Weekly phone tick -----------------------------------------------------------------

/**
 * Advances messages, replies, NPC outreach, invites, calls and the social feed by one week.
 * Called from the weekly simulation for both paces. Does not change player stats except the
 * small happiness of contact, and only in the weekly layer's own time.
 */
export function tickPhone(state: GameState, rng: Rng, inSession: boolean): void {
  if (!state.phone || !state.world) return;
  state.phone.callsThisWeek = 0;
  deliverReplies(state, rng);
  npcOutreach(state, rng, inSession);
  expireInvites(state);
  socialFeed(state, rng);
  // Unanswered incoming call becomes missed.
  if (state.phone.ringing) {
    const npcId = state.phone.ringing;
    state.phone.ringing = null;
    logCall(state, { id: id(state), npc: npcId, week: state.weeksLived, outgoing: false, outcome: 'missed' });
    const npc = state.world.npcs[npcId];
    if (npc) {
      notify(state, 'call', t`Missed call from ${npcFirst(npc)}.`, false, npcId);
      remember(state, npc, 'missed-call', t`${npcFirst(npc)} called and you missed it.`);
    }
  }
  // Threads the player never answers slowly cost goodwill.
  for (const thread of state.phone.threads) {
    if (!thread.awaiting) continue;
    const last = thread.messages[thread.messages.length - 1];
    if (!last || last.from !== 'npc' || state.weeksLived - last.week < (state.pace === 'life' ? 3 : 2)) continue;
    const npc = state.world.npcs[thread.members[0]!];
    if (!npc || thread.members.length > 1) continue;
    thread.awaiting = false;
    npc.bond.slights += 1;
    changeBond(state, npc, -0.8, -0.4);
    remember(state, npc, 'ignored', t`You left ${npcFirst(npc)} on read.`);
  }
}

function deliverReplies(state: GameState, rng: Rng): void {
  for (const thread of state.phone.threads) {
    if (thread.members.length !== 1) continue;
    const npc = state.world.npcs[thread.members[0]!];
    if (!npc || npc.gone) continue;
    const due = thread.messages.filter((msg) => msg.from === 'player' && msg.status === 'waiting' && msg.replyAt != null && state.weeksLived >= msg.week + msg.replyAt);
    const latest = due[due.length - 1];
    for (const msg of due) {
      if (msg !== latest) {
        msg.replyAt = undefined;
        msg.status = 'silent';
      }
    }
    if (latest) deliverOne(state, thread, npc, latest, rng);
    // Older saves have replyAt without status. Answer those once, the same way.
    for (const msg of thread.messages) {
      if (msg.from !== 'player' || msg.status || msg.replyAt === undefined || msg.replyAt === null) continue;
      if (state.weeksLived < msg.week + msg.replyAt) continue;
      msg.ask = msg.ask ?? (msg as ChatMessage & { ask?: string }).ask ?? 'hi';
      deliverOne(state, thread, npc, msg, rng);
    }
    for (const msg of thread.messages) {
      if (msg.from === 'player' && msg.status === 'silent' && msg.replyAt === null && state.weeksLived >= msg.week + 2) {
        msg.replyAt = undefined;
        remember(state, npc, 'ignored', t`${npcFirst(npc)} never answered you.`);
        changeBond(state, npc, -0.4, -0.6);
      }
    }
  }
}

function npcOutreach(state: GameState, rng: Rng, inSession: boolean): void {
  const people = contacts(state).filter((n) => n.bond.phone && !n.gone);
  // At most two unsolicited contacts a week, favoring people who like the player and are reliable.
  const ranked = people
    .map((npc) => ({ npc, score: npc.interest + npc.bond.affection * 0.5 + npc.mood + rng.int(0, 30) }))
    .sort((a, b) => b.score - a.score);
  let sent = 0;
  for (const { npc } of ranked) {
    if (sent >= 2) break;
    const thread = state.phone.threads.find((th) => th.members.length === 1 && th.members[0] === npc.id);
    if (thread?.awaiting) continue;
    const chance = clamp((npc.interest - 35) / 120 + npc.personality.sociability / 400, 0.02, 0.45);
    if (!rng.chance(chance)) continue;
    sent += 1;
    if (rng.chance(0.35) && state.phone.invites.filter((i) => i.status === 'pending').length < 3) {
      makeInvite(state, npc, rng);
    } else if (rng.chance(0.12) && !state.phone.ringing) {
      state.phone.ringing = npc.id;
      notify(state, 'call', t`${npcFirst(npc)} is calling.`, true, npc.id);
    } else {
      const th = threadFor(state, npc.id);
      push(state, th, 'npc', npc.mood < -12 ? pickFresh(rng, TIRED[npc.voice], lastNpcText(th)) : voiced(npc, toneOf(npc) === 'close' ? HI.close : OPENERS, rng));
      notify(state, 'message', t`${npcFirst(npc)} messaged you.`, false, th.id);
    }
    void inSession;
  }
  // Group chat among close friends, rarely.
  if (rng.chance(0.08)) groupChirp(state, rng);
}

function makeInvite(state: GameState, npc: Npc, rng: Rng): void {
  const slots: SlotId[] = ['wed', 'thu', 'fri', 'sat-day', 'sat-night', 'sun-day'];
  const open = slots.filter((slot) => npcFree(state, npc, slot, state.time.term !== 'summer'));
  const slot = open.length ? rng.pick(open) : rng.pick(slots);
  const kinds = npc.interests.includes('books') || npc.goals.includes('grades') ? ['study', 'coffee'] : ['coffee', 'food', 'walk', 'party'];
  const kind = rng.pick(kinds);
  const invite: Invite = { id: id(state), npc: npc.id, week: state.weeksLived, slot, what: rng.pick(INVITES[kind] ?? INVITES.coffee!), status: 'pending' };
  state.phone.invites.unshift(invite);
  if (state.phone.invites.length > 12) state.phone.invites.length = 12;
  const thread = threadFor(state, npc.id);
  push(state, thread, 'npc', invite.what);
  notify(state, 'invite', t`${npcFirst(npc)} invited you.`, true, String(invite.id));
}

function expireInvites(state: GameState): void {
  for (const invite of state.phone.invites) {
    if (invite.status === 'pending' && state.weeksLived - invite.week >= (state.pace === 'life' ? 3 : 1)) {
      invite.status = 'expired';
      const npc = state.world.npcs[invite.npc];
      if (npc) {
        changeBond(state, npc, -1, -0.5);
        remember(state, npc, 'ignored', t`You never answered ${npcFirst(npc)}’s invitation.`);
      }
    }
    // Accepted invitations are settled by the week that was just lived, not expired here.
  }
}

/** Marks accepted invites whose person was actually seen this week as kept. */
export function settleInvites(state: GameState, seenIds: Set<string>): void {
  for (const invite of state.phone?.invites ?? []) {
    if (invite.status !== 'accepted') continue;
    const npc = state.world.npcs[invite.npc];
    if (!npc) continue;
    if (seenIds.has(npc.id) || (npc.cast && seenIds.has(`cast:${npc.cast}`))) {
      invite.status = 'expired';
      const open = npc.memories.find((m) => m.open && m.kind === 'promise');
      if (open) open.open = false;
      remember(state, npc, 'kept', t`You showed up for ${npcFirst(npc)}.`);
      changeBond(state, npc, 2, 1.5);
    }
  }
}

/** Accepted invites still waiting, for the planner. */
export function pendingInvites(state: GameState): Invite[] {
  return (state.phone?.invites ?? []).filter((i) => i.status === 'accepted' || i.status === 'pending');
}

function socialFeed(state: GameState, rng: Rng): void {
  const authors = npcsVisible(state);
  if (!authors.length) return;
  const posts = rng.chance(0.85) ? rng.int(1, 2) : 0;
  for (let i = 0; i < posts; i += 1) {
    const author = rng.pick(authors);
    const text = postText(state, author, rng);
    state.phone.feed.unshift({ id: id(state), author: author.id, week: state.weeksLived, text, likes: rng.int(0, 40), liked: false, replies: rng.int(0, 8) });
  }
  // World news becomes posts from the people involved.
  for (const item of state.world.news.filter((n) => n.week === state.weeksLived)) {
    state.phone.feed.unshift({ id: id(state), author: item.a, week: item.week, text: item.text, likes: rng.int(2, 60), liked: false, replies: rng.int(0, 12) });
  }
  if (state.phone.feed.length > FEED_CAP) state.phone.feed.length = FEED_CAP;
}

function npcsVisible(state: GameState): Npc[] {
  return Object.values(state.world.npcs).filter((n) => n.bond.contact && !n.gone);
}

function postText(state: GameState, npc: Npc, rng: Rng): string {
  const name = npcFirst(npc);
  const interest = npc.interests[0] ?? 'music';
  const datingTie = tiesOf(state, npc.id).find((tie) => tie.kind === 'dating');
  const lines = [
    t`${name} posted about ${interestWord(interest)}.`,
    t`${name} is at the library and unhappy about it.`,
    t`${name} shared a photo of the quad in bad weather.`,
    npc.mood > 10 ? t`${name} seems to be having a good week.` : t`${name} posted something vague and a little tired.`,
  ];
  if (datingTie) {
    const otherId = datingTie.a === npc.id ? datingTie.b : datingTie.a;
    const other = state.world.npcs[otherId];
    if (other) lines.push(t`${name} posted a photo with ${npcFirst(other)}.`);
  }
  if (npc.routine.job) lines.push(t`${name} complained about a closing shift.`);
  if (state.time.focus === 'finals' || state.time.focus === 'midterm') lines.push(t`${name} is pretending exams are not real.`);
  return rng.pick(lines);
}

function interestWord(interest: string): string {
  const labels: Record<string, string> = {
    music: t('a song on repeat'),
    games: t('a game that ate the evening'),
    sports: t('a game they watched'),
    film: t('a movie'),
    books: t('a book'),
    cooking: t('something they cooked'),
    climbing: t('the climbing gym'),
    art: t('something they made'),
    debate: t('an argument they won'),
    volunteering: t('a volunteer shift'),
    startups: t('a startup idea'),
    anime: t('a show'),
    running: t('a run'),
    photography: t('a photo'),
  };
  return labels[interest] ?? t('their week');
}

function groupChirp(state: GameState, rng: Rng): void {
  const friends = contacts(state).filter((n) => n.bond.affection > 20 && !n.cast || n.cast === 'friend' || n.cast === 'roommate');
  if (friends.length < 2) return;
  const members = friends.slice(0, 3).map((n) => n.id);
  const key = `g:${members.slice().sort().join(',')}`;
  let thread = state.phone.threads.find((th) => th.id === key);
  if (!thread) {
    thread = { id: key, members, title: t('Group chat'), messages: [], unread: 0, awaiting: false };
    state.phone.threads.unshift(thread);
  }
  const speaker = rng.pick(members);
  const npc = state.world.npcs[speaker];
  if (!npc) return;
  push(state, thread, 'npc', t`${npcFirst(npc)}: ${voiced(npc, OPENERS, rng)}`);
  notify(state, 'message', t('New message in the group chat.'), false, thread.id);
}

/** Ensures every known cast member has a thread the first time the phone is opened. */
export function syncPhoneContacts(state: GameState): void {
  for (const npc of contacts(state)) {
    if (npc.bond.phone) threadFor(state, npc.id);
  }
}

export function displayName(state: GameState, id: string): string {
  return state.world.npcs[id]?.name ?? firstName(id);
}
