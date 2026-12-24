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

const REPLIES: Pool = {
  upbeat: [t('love that. talk soon!'), t('ok yes. see you'), t('haha fair')],
  dry: [t('noted'), t('fine'), t('that tracks')],
  warm: [t('that means a lot. thank you.'), t('glad you said that.'), t('anytime, really.')],
  anxious: [t('ok good. I was worried'), t('thank you for answering!!'), t('sorry again. ok.')],
  formal: [t('Understood. Thank you.'), t('Appreciated.'), t('Very well.')],
  blunt: [t('ok'), t('cool'), t('works')],
  goofy: [t('incredible. historic.'), t('I will allow it'), t('lol ok boss')],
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

/** How many weeks until this NPC answers, from reliability, mood and relationship. */
function replyDelay(npc: Npc, rng: Rng): number | null {
  const reliability = npc.personality.reliability;
  const ghost = (100 - reliability) / 220 + (npc.bond.affection < 0 ? 0.25 : 0) + npc.bond.slights * 0.05 - npc.mood / 400;
  if (rng.chance(clamp(ghost, 0.02, 0.6))) return null;
  if (reliability > 70 || npc.bond.affection > 50) return rng.chance(0.7) ? 0 : 1;
  return rng.int(0, 2);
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
  const line = PLAYER_LINES.find((l) => l.id === lineId) ?? PLAYER_LINES[0]!;
  const thread = threadFor(state, npcId);
  const msg = push(state, thread, 'player', line.text);
  msg.replyAt = replyDelay(npc, rng);
  // Remember which line this was, so the reply can react to it.
  (msg as ChatMessage & { ask?: string }).ask = line.id;
  npc.bond.lastContact = state.weeksLived;
  if (line.id === 'sorry' && npc.bond.slights > 0) {
    npc.bond.slights = Math.max(0, npc.bond.slights - 1);
    changeBond(state, npc, 1, 1);
  }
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
  if (state.pace === 'weekly') state.stats.energy = clamp(state.stats.energy - 3, 0, 100);
  state.phone.callsThisWeek += 1;
  const answerChance = clamp(0.35 + npc.personality.reliability / 250 + npc.bond.affection / 300 + npc.mood / 400 - (npc.routine.job ? 0.08 : 0), 0.08, 0.92);
  if (rng.chance(answerChance)) {
    record.outcome = 'answered';
    record.text = callLine(npc, rng);
    changeBond(state, npc, 1.5, 0.5);
    npc.away = 0;
    revealFact(state, npc, rng);
    if (state.pace === 'weekly') state.stats.happiness = clamp(state.stats.happiness + 1, 0, 100);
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
    if (state.pace === 'weekly') state.stats.energy = clamp(state.stats.energy - 2, 0, 100);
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
    if (!last || last.from !== 'npc' || state.weeksLived - last.week < 2) continue;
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
    for (const msg of thread.messages) {
      if (msg.from !== 'player' || msg.replyAt === undefined || msg.replyAt === null) continue;
      if (state.weeksLived < msg.week + msg.replyAt) continue;
      msg.replyAt = undefined;
      const asked = (msg as ChatMessage & { ask?: string }).ask === 'hang';
      if (asked && rng.chance(0.55 + npc.bond.affection / 300)) {
        makeInvite(state, npc, rng);
        push(state, thread, 'npc', t('yes! I’ll text you a time'));
      } else if (asked) {
        push(state, thread, 'npc', voiced(npc, BUSY, rng));
      } else {
        push(state, thread, 'npc', voiced(npc, REPLIES, rng));
        if (rng.chance(0.45)) revealFact(state, npc, rng);
      }
      notify(state, 'message', t`${npcFirst(npc)} replied.`, false, thread.id);
    }
    // A reply that was promised and never came.
    for (const msg of thread.messages) {
      if (msg.from === 'player' && msg.replyAt === null && state.weeksLived >= msg.week + 2) {
        msg.replyAt = undefined;
        remember(state, npc, 'ignored', t`${npcFirst(npc)} never answered you.`);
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
      push(state, th, 'npc', voiced(npc, OPENERS, rng));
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
    if (invite.status === 'pending' && state.weeksLived - invite.week >= 1) {
      invite.status = 'expired';
      const npc = state.world.npcs[invite.npc];
      if (npc) {
        changeBond(state, npc, -1, -0.5);
        remember(state, npc, 'ignored', t`You never answered ${npcFirst(npc)}’s invitation.`);
      }
    } else if (invite.status === 'accepted' && state.weeksLived - invite.week >= 1) {
      // Accepted but the week passed without the meeting: resolved by the planner hook.
      invite.status = 'expired';
    }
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
