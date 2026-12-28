import { t } from '../../i18n/text';
import type { Outcome } from '../events/types';
import { clamp, weightedPick, type Rng } from '../rng';
import { hasTrait } from '../traits';
import type { GameState } from '../types';
import { canStart, num, runOf, str, type ChainData, type ChainDef, type ChainRun, type ChainStep } from './chains';
import { candidacy, EMPLOYERS, employerById, pickEmployer, roleFor, type Employer } from './employers';
import { opt, out, scene } from './kit';
import { home, inSession, variant, type DailyEvent } from './state';

const ID = 'career';
/** Interview score needed for an offer. */
export const OFFER_BAR = 0.66;
const run = (s: GameState) => runOf(s, ID);
const firm = (s: GameState) => employerById(str(run(s), 'employer'));

const DAYS = [t('Monday'), t('Tuesday'), t('Wednesday'), t('Thursday'), t('Friday')];

function go(to: string, data: ChainData = {}, delay = 1): ChainStep {
  return { chain: ID, to, data, delay };
}

function end(outcome: string): ChainStep {
  return { chain: ID, end: outcome };
}

/** Employers the player has already chased recently. */
function recentEmployers(s: GameState): string[] {
  return (s.daily?.marks ?? []).filter((m) => m.startsWith('employer:')).slice(-3).map((m) => m.slice(9));
}

export function careerOpen(s: GameState, replacing?: string): boolean {
  return canStart(s, ID, replacing) && !s.flags.earlyOfferEmployer && s.time.year >= 2;
}

/** Starts the career chain with a follow-up from an employer. */
export function careerLead(s: GameState, rng: Rng, lead: string, extra: ChainData = {}, employer?: Employer): ChainStep {
  const e = employer ?? pickEmployer(s, rng, recentEmployers(s));
  return go('lead', { employer: e.id, lead, ...extra }, rng.int(0, 2));
}

export function careerScreen(s: GameState, rng: Rng, extra: ChainData = {}): ChainStep {
  const e = pickEmployer(s, rng, recentEmployers(s));
  return go('invite', { employer: e.id, lead: 'apply', day: rng.int(0, 4), ...extra }, rng.int(0, 1));
}

function leadKind(s: GameState, rng: Rng, approach: string): string {
  const kinds = ['contact', 'apply', 'resume', 'internship'];
  const weights: Record<string, number[]> = {
    circuit: [2, 3, 2, 1],
    one: [4, 1, 1, 2],
    cards: [1, 3, 3, 1],
    early: [0.5, 2, 1, 0.5],
  };
  const w = weights[approach] ?? [1, 1, 1, 1];
  return weightedPick(kinds, (k) => w[kinds.indexOf(k)]! * (k === 'internship' && s.time.year >= 4 ? 0.2 : 1), rng);
}

function fairOutcome(s: GameState, rng: Rng, approach: string, chance: number, text: string, effects: Parameters<typeof out>[1], applications = 0): Outcome {
  const e = EMPLOYERS[variant(s)] ?? EMPLOYERS[0]!;
  const employer = approach === 'one' || rng.chance(0.5) ? e : pickEmployer(s, rng, recentEmployers(s));
  const p = clamp(chance + (candidacy(s, employer) - 0.3) * 0.6, 0.05, 0.9);
  const extra = { applications };
  if (!rng.chance(p)) return out(text, effects, { focus: ['career'] }, extra);
  const impression = approach === 'one' ? 0.1 : approach === 'circuit' ? 0.04 : 0;
  return out(text, effects, { focus: ['career'], mark: `employer:${employer.id}`, chain: careerLead(s, rng, leadKind(s, rng, approach), { impression }, employer) }, extra);
}

export const careerFair: DailyEvent = scene('career-fair', t('Career fair'), ['career'], 'career', {
  variants: EMPLOYERS.length,
  cooldown: 14,
  pickVariant: (s, rng) => EMPLOYERS.indexOf(pickEmployer(s, rng, recentEmployers(s))),
  odds: (s) => {
    if (!inSession(s) || !careerOpen(s) || s.time.focus === 'finals') return 0;
    const season = s.time.term === 'fall' ? 1.4 : 1;
    return (s.time.year >= 3 ? 1.6 : 0.9) * season;
  },
  narration: (s) => {
    const e = EMPLOYERS[variant(s)] ?? EMPLOYERS[0]!;
    const opening = s.time.term === 'fall'
      ? t('The fall career fair has taken over the student union. Everyone is wearing their one good shirt.')
      : t('The spring career fair is smaller and more anxious. The recruiters have fewer openings and the same smiles.');
    return `${opening}\n\n${e.pitch}`;
  },
  choices: (s) => {
    const e = EMPLOYERS[variant(s)] ?? EMPLOYERS[0]!;
    return [
      opt('circuit', t('Talk to several companies'), ({ state, rng }) => fairOutcome(state, rng, 'circuit', 0.6, t('You work the room until your handshake wears out. A few recruiters write your name down.'), { network: 3, energy: -3, stress: 2 }, 2)),
      opt('one', t`Focus on ${e.name}`, ({ state, rng }) => fairOutcome(state, rng, 'one', 0.7, t`You spend twenty real minutes at the ${e.name} booth. The recruiter remembers your name by the end.`, { network: 3, skills: 1, stress: 1 })),
      opt('cards', t('Collect business cards'), ({ state, rng }) => fairOutcome(state, rng, 'cards', 0.4, t('You leave with a stack of business cards and a free water bottle.'), { network: 1.5, energy: -1 }, 1)),
      opt('early', t('Leave early'), ({ state, rng }) => fairOutcome(state, rng, 'early', 0.2, t('You visit two booths and escape before the crowd thickens.'), { network: 0.5, stress: -1 })),
      opt('skip', t('Skip the fair'), () => out(t('You skip the career fair and spend the afternoon on your own work.'), { stress: -2 }, { focus: ['study'] })),
    ];
  },
});

const lead = scene('career-lead', t('A follow-up'), ['career'], home, {
  followUp: true,
  odds: () => 0,
  narration: (s) => {
    const e = firm(s);
    const role = roleFor(s, e);
    switch (str(run(s), 'lead')) {
      case 'contact': return t`A recruiter from ${e.name} emails you directly. They remember your conversation and mention an opening: ${role}.`;
      case 'resume': return t`${e.name} asks for your résumé. The email is short and has your actual name in it.`;
      case 'internship': return t`You come across an internship posting at ${e.name}. It reads like it was written for someone a lot like you.`;
      case 'referral': return t`Your professor has passed your name to ${e.name}. They are expecting to hear from you.`;
      default: return t`${e.name} invites you to apply for a ${role} position. The link expires in a week.`;
    }
  },
  choices: () => [
    opt('apply', t('Apply immediately'), ({ state, rng }) => screen(state, rng, 0, t('You send the application before you can talk yourself out of it.'), { stress: 1 })),
    opt('resume', t('Improve your résumé first'), ({ state, rng }) => {
      if (rng.chance(0.15)) return out(t('By the time your résumé is perfect, the posting has closed.'), { stress: 3, happiness: -2, skills: 0.5 }, { focus: ['career'], chain: end('too-late') });
      return screen(state, rng, 0.1, t('You rewrite every line until it sounds like someone worth hiring, then hit send.'), { skills: 1, energy: -2 });
    }),
    opt('recommend', t('Ask a professor for a recommendation'), ({ state, rng }) => {
      const mentor = state.cast.mentor;
      if (mentor.affection < 5 || rng.chance(0.2)) return screen(state, rng, 0.02, t('Your professor is too busy to write a letter. You apply anyway.'), { stress: 2 });
      const result = screen(state, rng, 0.15, t('Your professor writes a generous letter. You attach it and apply.'), { stress: -1, reputation: 1 });
      result.rel = [{ who: 'mentor', affection: 2, trust: 2 }];
      if (state.recommendations < 2) result.recommendations = 1;
      return result;
    }),
    opt('ignore', t('Ignore the opportunity'), () => out(t('You leave the email unread until it stops mattering.'), { stress: -1 }, { chain: end('ignored') })),
  ],
});

function screen(s: GameState, rng: Rng, boost: number, text: string, effects: Parameters<typeof out>[1]): Outcome {
  const r = run(s);
  const e = firm(s);
  const referral = str(r, 'lead') === 'referral' ? 0.15 : 0;
  const p = clamp(0.35 + candidacy(s, e) * 0.8 + boost + num(r, 'impression') + referral, 0.2, 0.9);
  const focus = ['career' as const];
  if (rng.chance(p)) return out(text, effects, { focus, chain: go('invite', { boost, day: rng.int(0, 4) }, rng.int(0, 1)) }, { applications: 1 });
  return out(`${text}\n\n${t('A few days later, a polite form letter thanks you for your interest.')}`, { ...effects, happiness: -2 }, { focus, chain: end('screened-out') }, { applications: 1, ghosts: 1 });
}

const invite = scene('career-invite', t('Interview invitation'), ['career'], home, {
  followUp: true,
  odds: () => 0,
  narration: (s) => {
    const e = firm(s);
    const day = DAYS[num(run(s), 'day')] ?? DAYS[0]!;
    return t`${e.name} wants to interview you for the ${roleFor(s, e)} role. Your interview is scheduled for ${day} morning.`;
  },
  choices: () => [
    opt('prepare', t('Start preparing now'), () => out(t('You block out evenings for preparation. The calendar looks serious for once.'), { stress: 1, energy: -1, skills: 0.5 }, { focus: ['career', 'career'], chain: go('interview', { prep: 0.08 }, 0) })),
    opt('mock', t('Do a mock interview with a friend'), ({ state, rng }) => rng.chance(0.5 + state.stats.social / 200)
      ? out(t('A friend grills you over dinner. You hear your own filler words for the first time.'), { social: 1, stress: -1, skills: 0.5 }, { focus: ['career'], chain: go('interview', { prep: 0.1 }, 0) })
      : out(t('The mock interview turns into an hour of gossip. You are at least more relaxed.'), { social: 1, stress: -2 }, { chain: go('interview', { prep: 0.03 }, 0) })),
    opt('wing', t('Figure it out on the day'), () => out(t('You accept the invitation and decide to trust your instincts.'), { stress: -1 }, { chain: go('interview', { prep: 0 }, 0) }), { wild: true }),
  ],
});

function verdict(s: GameState, rng: Rng, approach: number, text: string, effects: Parameters<typeof out>[1]): Outcome {
  const r = run(s);
  const e = firm(s);
  const round = num(r, 'round');
  const score = candidacy(s, e) + num(r, 'prep') + num(r, 'impression') * 0.5 + num(r, 'boost') * 0.3 + approach + (round ? 0.05 : 0) + rng.range(-0.15, 0.15);
  const data = { score: Math.round(score * 100) };
  const extra = { interviews: 1 };
  if (!round && score > OFFER_BAR - 0.1 && score < OFFER_BAR + 0.08 && rng.chance(0.6)) {
    return out(`${text}\n\n${t('They would like to see you for a second round.')}`, { ...effects, stress: (effects.stress ?? 0) + 2 }, { chain: go('interview', { round: 1, prep: num(r, 'prep') * 0.5 }, 1) }, extra);
  }
  if (rng.chance(0.12)) {
    return out(`${text}\n\n${t('They say they will be in touch. Weeks pass. Nobody is in touch.')}`, { ...effects, happiness: -2 }, { chain: end('no-response') }, { ...extra, ghosts: 1 });
  }
  if (rng.chance(0.25)) {
    return out(`${text}\n\n${t('The decision is delayed. You check your inbox more than is healthy.')}`, { ...effects, stress: (effects.stress ?? 0) + 2 }, { chain: go('verdict', data, 2) }, extra);
  }
  return out(text, effects, { chain: go('verdict', data, 0) }, extra);
}

const interview = scene('career-interview', t('The interview'), ['career'], 'office', {
  followUp: true,
  odds: () => 0,
  narration: (s) => {
    const e = firm(s);
    return num(run(s), 'round')
      ? t`Second round at ${e.name}. This time there are three interviewers and no small talk.`
      : t`Interview day at ${e.name}, ${e.kind}. You have rehearsed your name in the elevator.`;
  },
  speaker: (s) => ({ name: firm(s).name, line: firm(s).question }),
  choices: (s) => {
    const e = firm(s);
    return [
      opt('thorough', t('Prepare thoroughly'), ({ state, rng }) => verdict(state, rng, 0.14, t('You walk in knowing your own story cold. The answers come out in order.'), { energy: -3, stress: 2 })),
      opt('research', t('Research the company'), ({ state, rng }) => verdict(state, rng, e.id === 'consulting' || e.id === 'finance' || e.id === 'government' ? 0.15 : 0.08, t('You mention one of their recent projects. The interviewer sits up a little straighter.'), { energy: -1, skills: 0.5 })),
      opt('practice', t('Practice interview questions'), ({ state, rng }) => verdict(state, rng, hasTrait(state, 'anxious') || hasTrait(state, 'introverted') ? 0.15 : 0.09, t('You practiced the hard questions out loud, and one of them actually comes up.'), { energy: -1, stress: -1 })),
      opt('unprepared', t('Show up unprepared'), ({ state, rng }) => verdict(state, rng, hasTrait(state, 'charming') ? -0.05 : -0.15, t('You improvise. Some of it is charming. Some of it is just noise.'), { stress: 3 }), { wild: true }),
      opt('late', t('Oversleep and arrive late'), ({ state, rng }) => verdict(state, rng, -0.25, t('You arrive eleven minutes late, out of breath, apologizing to everyone including the receptionist.'), { stress: 5, reputation: -1 }), { wild: true }),
      opt('cancel', t('Cancel the interview'), () => out(t('You send a cancellation email and feel relieved for about an hour.'), { stress: -3, reputation: -1 }, { chain: end('cancelled') })),
    ];
  },
});

export function offerKind(s: GameState, r: ChainRun): 'job' | 'internship' | 'rejected' {
  const score = num(r, 'score') / 100;
  if (score < OFFER_BAR) return 'rejected';
  if (str(r, 'lead') === 'internship' || s.time.year < 4) return 'internship';
  return score >= OFFER_BAR + 0.16 ? 'job' : 'rejected';
}

const decision = scene('career-verdict', t('The answer'), ['career'], home, {
  followUp: true,
  odds: () => 0,
  narration: (s) => {
    const e = firm(s);
    const kind = offerKind(s, run(s));
    if (kind === 'job') return t`${e.name} offers you the ${roleFor(s, e)} position, starting after graduation.`;
    if (kind === 'internship') return t`${e.name} offers you a paid internship. The email uses an exclamation mark, which you choose to treasure.`;
    return t`${e.name} has decided to move forward with another candidate. The email wishes you the best in your search.`;
  },
  choices: (s) => {
    const e = firm(s);
    const role = roleFor(s, e);
    const kind = offerKind(s, run(s));
    if (kind === 'job') {
      return [
        opt('accept', t('Accept the offer'), () => out(t`You sign with ${e.name}. The future finally has an address.`, { happiness: 8, stress: -8 }, { chain: end('job') }, { offers: 1, flags: { earlyOfferEmployer: e.name, earlyOfferRole: role }, memory: t`You accepted an offer from ${e.name} before graduation.`, tone: 'warm', highlight: true })),
        opt('decline', t('Decline and keep searching'), () => out(t('You thank them and say no. It is either brave or foolish, and you will find out later.'), { stress: 2 }, { chain: end('declined') }, { offers: 1 })),
      ];
    }
    if (kind === 'internship') {
      return [
        opt('accept', t('Accept the offer'), ({ state }) => out(t`You take the internship at ${e.name}. Your schedule gets crowded and your résumé gets real.`, { money: 600, skills: 4, network: 3, energy: -3, termScore: inSession(state) ? -1 : 0 }, { focus: ['career'], chain: end('internship') }, { offers: 1, internship: { title: role, org: e.name, paid: true }, memory: t`You took a paid internship at ${e.name}.`, tone: 'warm', highlight: true })),
        opt('decline', t('Decline and protect your semester'), () => out(t('You turn it down and keep your evenings. They say to stay in touch.'), { stress: -2, network: 1 }, { chain: end('declined') }, { offers: 1 })),
      ];
    }
    return [
      opt('feedback', t('Ask for feedback'), ({ rng }) => rng.chance(0.5)
        ? out(t('The recruiter sends two honest sentences. They sting, and they are useful.'), { skills: 1.5, stress: 1 }, { focus: ['career'], chain: end('rejected') })
        : out(t('Nobody replies to your request for feedback.'), { stress: 2 }, { chain: end('rejected') })),
      opt('move-on', t('Shake it off'), () => out(t('You delete the email and go get something to eat.'), { stress: -1, happiness: -1 }, { focus: ['rest'], chain: end('rejected') })),
    ];
  },
});

export const careerChain: ChainDef = {
  id: ID,
  group: 'career',
  entry: ['lead', 'invite'],
  cooldown: 8,
  maxSteps: 6,
  blocked: (s) => (s.flags.earlyOfferEmployer ? 'already-hired' : null),
  stages: {
    lead: { event: lead, next: ['invite'] },
    invite: { event: invite, next: ['interview'] },
    interview: { event: interview, next: ['interview', 'verdict'] },
    verdict: { event: decision },
  },
};
