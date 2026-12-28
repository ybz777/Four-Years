import { t } from '../../i18n/text';
import { JOBS } from '../jobs';
import { majorById } from '../majors';
import { INTEREST_LABEL, npcFirst } from '../npc/generate';
import { receiveInThread } from '../npc/phone';
import { clamp } from '../rng';
import { dollars } from '../text';
import { hasTrait } from '../traits';
import type { GameState } from '../types';
import { CLUB_NAMES } from '../week';
import { careerLead, careerOpen } from './careerChain';
import { num, runOf, str, type ChainData, type ChainDef, type ChainStep } from './chains';
import { course, grade, opt, out, says, scene, warmth } from './kit';
import { castNpcOf, home, marked, sceneNpc, variant } from './state';

function steps(chain: string) {
  return {
    run: (s: GameState) => runOf(s, chain),
    go: (to: string, data: ChainData = {}, delay = 1, npc?: string): ChainStep => ({ chain, to, data, delay, ...(npc ? { npc } : {}) }),
    end: (outcome: string): ChainStep => ({ chain, end: outcome }),
  };
}

// ---- Skipping class -------------------------------------------------------------------------
export const slump = steps('slump');

const slumpChain: ChainDef = {
  id: 'slump',
  group: 'academic',
  entry: ['quiz'],
  cooldown: 12,
  maxSteps: 3,
  sameTerm: true,
  stages: {
    quiz: {
      session: true,
      next: ['grade'],
      event: scene('missed-quiz', t('The quiz you missed'), ['academic'], 'lecture', {
        followUp: true,
        odds: () => 0,
        narration: (s) => t`Back in ${course(s)}, everyone is comparing answers from a quiz you were not there for.`,
        choices: () => [
          opt('makeup', t('Ask for a makeup quiz'), ({ state, rng }) => rng.chance(0.45 + (hasTrait(state, 'disciplined') ? 0.15 : 0))
            ? out(t('Your professor lets you take a harder makeup version. You scrape through.'), { termScore: 0.4, energy: -2, stress: 2 }, { focus: ['study'], chain: slump.end('made-up') })
            : out(t('No makeups. The zero goes into the gradebook.'), { termScore: -1.2, stress: 3 }, { chain: slump.go('grade', {}, 0) })),
          opt('catchup', t('Catch up on your own'), ({ state, rng }) => out(t('You borrow notes and rebuild the missing week from scratch.'), { termScore: -0.3, energy: -3 }, { focus: ['study', 'study'], chain: state.termScore < 75 || rng.chance(0.4) ? slump.go('grade', { effort: 1 }, 0) : slump.end('recovered') })),
          opt('shrug', t('Shrug it off'), () => out(t('It was only one quiz. You decide to believe that.'), { termScore: -1.5, stress: -1 }, { focus: ['hobby'], chain: slump.go('grade', {}, 0) }), { wild: true }),
        ],
      }),
    },
    grade: {
      session: true,
      next: ['warning'],
      event: scene('poor-grade', t('A bad grade'), ['academic'], 'library', {
        followUp: true,
        odds: () => 0,
        narration: (s) => t`Your ${course(s)} grade has dropped a full letter. The portal highlights it in a very unhelpful red.`,
        choices: (s) => [
          opt('plan', t('Make a study plan'), ({ state, rng }) => {
            const effort = num(slump.run(s), 'effort');
            if (rng.chance(0.55 + effort * 0.2 + (hasTrait(state, 'disciplined') ? 0.15 : 0))) return out(t('The plan is boring and it works. Your next scores climb back up.'), { termScore: 2, energy: -3, stress: -1 }, { focus: ['study', 'study'], forgive: true, chain: slump.end('recovered') });
            return out(t('You try, but the hole is deeper than one good week can fill.'), { termScore: 0.5, energy: -3, stress: 3 }, { focus: ['study'], chain: slump.go('warning', {}, 0) });
          }),
          opt('office', t('Go to office hours'), ({ state, rng }) => rng.chance(warmth(castNpcOf(state, 'mentor')) + 0.1)
            ? out(t('Your professor offers extra credit and a blunt assessment of your habits.'), { termScore: 1.6, stress: 1 }, { focus: ['study'], bond: { npc: 'cast:mentor', affection: 2, trust: 2 }, chain: slump.end('recovered') })
            : out(t('Office hours are full. You leave with a handout and the same grade.'), { stress: 2 }, { chain: slump.go('warning', {}, 0) })),
          opt('hope', t('Hope the curve saves you'), () => out(t('The curve does not come.'), { termScore: -1, stress: -1 }, { chain: slump.go('warning', {}, 0) }), { wild: true }),
        ],
      }),
    },
    warning: {
      session: true,
      event: scene('slump-warning', t('Academic notice'), ['academic'], 'office', {
        followUp: true,
        odds: () => 0,
        narration: (s) => t`An academic advisor emails about your standing in ${course(s)}. The subject line says “Action required.”`,
        choices: () => [
          opt('meet', t('Meet the advisor'), () => out(t('The advisor maps out exactly what you need on the final. It is possible, barely.'), { termScore: 1.8, stress: -2, energy: -2 }, { focus: ['study', 'study'], forgive: true, chain: slump.end('warned') }, { memory: t('An academic notice pulled you back on track.'), tone: 'serious' }), { serious: true }),
          opt('ignore', t('Ignore the email'), () => out(t('You mark it as read. Nothing about your standing changes except for the worse.'), { termScore: -1.5, stress: 4, reputation: -2 }, { mark: 'ignored-advisor', chain: slump.end('ignored') }, { memory: t('You ignored an academic notice.'), tone: 'brutal' }), { wild: true }),
        ],
      }),
    },
  },
};

// ---- All-nighter ----------------------------------------------------------------------------
export const allnighter = steps('allnighter');

const allnighterChain: ChainDef = {
  id: 'allnighter',
  group: 'academic',
  entry: ['exhausted'],
  cooldown: 10,
  maxSteps: 3,
  sameTerm: true,
  stages: {
    exhausted: {
      session: true,
      next: ['exam'],
      event: scene('exhausted', t('Running on no sleep'), ['health', 'academic'], home, {
        followUp: true,
        odds: () => 0,
        narration: (s) => t`The all-nighter is still in your bones, and ${majorById(s.character.majorId).exam} is coming up.`,
        choices: () => [
          opt('sleep', t('Sleep it off'), () => out(t('You sleep eleven hours. Your brain comes back online in pieces.'), { energy: 6, health: 1, stress: -2 }, { focus: ['rest', 'rest'], chain: allnighter.go('exam', { ready: 3 }, 0) })),
          opt('coffee', t('More coffee, more notes'), () => out(t('You keep studying on caffeine and stubbornness.'), { energy: -4, stress: 3, termScore: 0.6 }, { focus: ['study', 'study'], chain: allnighter.go('exam', { ready: 1, wired: 1 }, 0) })),
          opt('walk', t('Get some air and a real meal'), () => out(t('A walk and an actual plate of food make you feel human again.'), { energy: 3, health: 2, money: -12 }, { focus: ['exercise'], chain: allnighter.go('exam', { ready: 2 }, 0) })),
        ],
      }),
    },
    exam: {
      session: true,
      next: ['recover'],
      event: scene('tired-exam', t('Exam day'), ['academic'], 'lecture', {
        followUp: true,
        odds: () => 0,
        narration: () => t('The exam is face down on your desk. Your pen feels heavier than usual.'),
        choices: (s) => {
          const r = allnighter.run(s);
          const base = num(r, 'ready') - num(r, 'wired') * 3;
          const take = (bonus: number, lead: string, energy: number) => ({ state, rng }: { state: GameState; rng: import('../rng').Rng }) => {
            const score = grade(state, rng, base + bonus);
            return out(`${lead}\n\n${t`You score ${score}/100.`}`, { termScore: (score - state.termScore) / 8, energy, stress: score < 60 ? 4 : 0 }, { chain: allnighter.go('recover', { score }, 0) });
          };
          return [
            opt('steady', t('Work through it steadily'), take(3, t('You take each question in order and refuse to rush.'), -2)),
            opt('rush', t('Finish fast and leave'), take(-3, t('You finish first. You are not sure that is a compliment.'), -1)),
          ];
        },
      }),
    },
    recover: {
      event: scene('recover', t('After the exam'), ['health'], home, {
        followUp: true,
        odds: () => 0,
        narration: (s) => num(allnighter.run(s), 'score') >= 80
          ? t('The exam went well. Your body would still like a word.')
          : t('The exam is over, and the exhaustion has finally caught up with you.'),
        choices: () => [
          opt('rest', t('Take a real day off'), () => out(t('You sleep, eat something green, and do nothing useful. It is glorious.'), { energy: 8, stress: -5, health: 2 }, { focus: ['rest', 'rest'], chain: allnighter.end('recovered') })),
          opt('friends', t('Celebrate with friends'), () => out(t('Cheap noodles and loud friends. You fall asleep on the couch halfway through.'), { happiness: 4, social: 2, energy: 2, money: -15 }, { chain: allnighter.end('celebrated') })),
          opt('push', t('Start on the next thing'), () => out(t('You open the next assignment immediately. Your eyelids disagree.'), { termScore: 0.5, energy: -3, stress: 3, health: -1 }, { focus: ['study'], chain: allnighter.end('pushed-on') })),
        ],
      }),
    },
  },
};

// ---- Professor and research -----------------------------------------------------------------
export const research = steps('research');

const researchChain: ChainDef = {
  id: 'research',
  group: 'career',
  entry: ['lab'],
  cooldown: 20,
  maxSteps: 2,
  blocked: (s) => (marked(s, 'ignored-professor') ? 'ignored-professor' : null),
  stages: {
    lab: {
      session: true,
      next: ['letter'],
      event: scene('research', t('A research opening'), ['academic', 'career'], 'office', {
        followUp: true,
        odds: () => 0,
        narration: (s) => t`${npcFirst(castNpcOf(s, 'mentor'))} invites you onto a research project in ${course(s)}.`,
        speaker: (s) => says(castNpcOf(s, 'mentor'), t('I need someone careful. I think that might be you.')),
        choices: () => [
          opt('commit', t('Commit to the research'), ({ state, rng }) => {
            if (state.stats.energy < 30 && rng.chance(0.5)) return out(t('You fall behind on the research and quietly step away.'), { stress: 3, skills: 1 }, { bond: { npc: 'cast:mentor', affection: -2, trust: -2 }, chain: research.end('dropped') });
            return out(t('You spend weeks on the data. One of your findings makes it into the write-up.'), { skills: 3, energy: -3, stress: 2 }, { focus: ['project', 'project'], bond: { npc: 'cast:mentor', affection: 4, trust: 4 }, chain: research.go('letter', {}, 2) }, { research: true, gradIntent: 1, memory: t('Your work made it into a professor’s research.'), tone: 'warm', highlight: true });
          }),
          opt('assist', t('Help out part-time'), () => out(t('You help a few hours a week. It is useful, if modest.'), { skills: 1.5, energy: -1 }, { focus: ['project'], bond: { npc: 'cast:mentor', affection: 2, trust: 2 }, chain: research.go('letter', { modest: 1 }, 2) })),
          opt('pass', t('Turn it down'), () => out(t('You decline politely. The professor thanks you for considering it.'), { energy: 2 }, { chain: research.end('declined') })),
        ],
      }),
    },
    letter: {
      event: scene('research-letter', t('A recommendation'), ['career'], 'office', {
        followUp: true,
        odds: () => 0,
        narration: (s) => t`${npcFirst(castNpcOf(s, 'mentor'))} offers to write you a recommendation and mentions a contact in industry.`,
        choices: (s) => {
          const modest = num(research.run(s), 'modest');
          return [
            opt('refer', t('Ask for an introduction'), ({ state, rng }) => {
              const result = out(t('Your professor sends the introduction that afternoon.'), { network: 3, happiness: 3 }, {}, { recommendations: modest ? 0 : 1 });
              result.daily!.chain = careerOpen(state, 'research')
                ? careerLead(state, rng, 'referral')
                : research.end('recommended');
              return result;
            }),
            opt('letter', t('Keep the letter for later'), () => out(t('You save the letter for graduate school or the right job.'), { reputation: 2 }, { chain: research.end('recommended') }, { recommendations: 1, gradIntent: 1 })),
          ];
        },
      }),
    },
  },
};

// ---- New friendship -------------------------------------------------------------------------
export const friendship = steps('friendship');

const OPENERS = [
  t('hey, it’s me from the other night. how’s your week?'),
  t('random question but are you free this weekend'),
  t('i just saw something that reminded me of you lol'),
];

const friendshipChain: ChainDef = {
  id: 'friendship',
  group: 'social',
  entry: ['text'],
  cooldown: 10,
  maxSteps: 2,
  stages: {
    text: {
      needsNpc: true,
      next: ['meet'],
      onEnter: (s, r, rng) => {
        r.data.opener = rng.int(0, OPENERS.length - 1);
        if (r.npc) receiveInThread(s, r.npc, OPENERS[num(r, 'opener')]!);
      },
      event: scene('new-text', t('A text from someone new'), ['social'], home, {
        followUp: true,
        odds: () => 0,
        narration: (s) => t`${npcFirst(sceneNpc(s))}, whom you met recently, has texted you first.`,
        speaker: (s) => says(sceneNpc(s), OPENERS[num(friendship.run(s), 'opener')] ?? OPENERS[0]!),
        choices: (s) => {
          const npc = sceneNpc(s);
          const name = npcFirst(npc);
          return [
            opt('chat', t('Keep the conversation going'), ({ rng }) => rng.chance(warmth(npc) + 0.2)
              ? out(t`You and ${name} text back and forth all evening. By midnight you have an inside joke.`, { social: 2, happiness: 3 }, { reply: { npc: npc.id, line: 'answer' }, bond: { npc: npc.id, affection: 4, trust: 2 }, chain: friendship.go('meet', { spark: 1 }) })
              : out(t('The replies get shorter and shorter until the conversation fades out.'), { happiness: -1 }, { reply: { npc: npc.id, line: 'answer' }, bond: { npc: npc.id, affection: 0.5 }, chain: friendship.end('faded') })),
            opt('plans', t('Suggest meeting up'), () => out(t`${name} says yes. You pick a day.`, { social: 1 }, { reply: { npc: npc.id, line: 'hi' }, bond: { npc: npc.id, affection: 2, trust: 1 }, chain: friendship.go('meet', {}, 0) })),
            opt('read', t('Leave it on read'), () => out(t('You mean to answer later and never do.'), { energy: 1 }, { bond: { npc: npc.id, affection: -3, trust: -1, slight: true }, chain: friendship.end('ignored') })),
          ];
        },
      }),
    },
    meet: {
      needsNpc: true,
      event: scene('new-friend', t('Meeting up'), ['social', 'warm'], (s) => (variant(s) === 0 ? 'cafe' : 'quad'), {
        followUp: true,
        variants: 2,
        odds: () => 0,
        narration: (s) => {
          const npc = sceneNpc(s);
          return t`You meet ${npcFirst(npc)} again. They want to show you something about ${INTEREST_LABEL[npc.interests[0]!]}.`;
        },
        choices: (s) => {
          const npc = sceneNpc(s);
          const name = npcFirst(npc);
          const spark = num(friendship.run(s), 'spark') * 0.15;
          return [
            opt('join', t('Give it a real try'), ({ rng }) => rng.chance(warmth(npc) + spark)
              ? out(t`You lose track of time. ${name} has quietly become one of your people.`, { happiness: 5, social: 3, stress: -2 }, { with: npc.id, bond: { npc: npc.id, affection: 8, trust: 5, reveal: true, memory: t('You became real friends.'), kind: 'hangout' }, chain: friendship.end('friends') }, { memory: t`${name} became a real friend.`, tone: 'warm' })
              : out(t('It is pleasant enough, but you both sense this will stay casual.'), { social: 1 }, { with: npc.id, bond: { npc: npc.id, affection: 2 }, chain: friendship.end('acquaintances') })),
            opt('short', t('Keep it short'), () => out(t('You stay for an hour and part on friendly terms.'), { social: 1, happiness: 1 }, { bond: { npc: npc.id, affection: 2, trust: 1 }, chain: friendship.end('acquaintances') })),
          ];
        },
      }),
    },
  },
};

// ---- Club -----------------------------------------------------------------------------------
export const club = steps('club');
const clubName = (s: GameState) => s.clubs[0] ?? CLUB_NAMES[s.seed % CLUB_NAMES.length]!;

const clubChain: ChainDef = {
  id: 'club',
  group: 'social',
  entry: ['meeting'],
  cooldown: 16,
  maxSteps: 3,
  stages: {
    meeting: {
      session: true,
      next: ['members'],
      event: scene('club-meeting', t('The next meeting'), ['social'], 'lecture', {
        followUp: true,
        odds: () => 0,
        narration: (s) => t`${clubName(s)} meets again this week. This time someone saved you a seat.`,
        choices: (s) => {
          const name = clubName(s);
          return [
            opt('attend', t('Go to the meeting'), () => out(t('You show up again. People start using your name.'), { social: 2, happiness: 2 }, { focus: ['club'], chain: club.go('members') }, { club: name })),
            opt('skip', t('Skip it'), () => out(t('You miss the meeting, and then the next one. The club becomes a group chat you muted.'), { energy: 1 }, { focus: ['rest'], chain: club.end('drifted') })),
          ];
        },
      }),
    },
    members: {
      session: true,
      next: ['lead'],
      blocked: (s) => (s.clubs.length ? null : 'no-club'),
      event: scene('club-members', t('The regulars'), ['social'], 'dining', {
        followUp: true,
        odds: () => 0,
        narration: (s) => t`The regulars from ${clubName(s)} invite you to dinner after the meeting.`,
        choices: () => [
          opt('dinner', t('Join them for dinner'), () => out(t('Over dinner you learn who actually runs things and why the treasurer is feared.'), { social: 3, happiness: 3, money: -10, network: 1 }, { focus: ['club'], chain: club.go('lead', { known: 1 }, 2) }, { ties: 1 })),
          opt('help', t('Stay and help clean up'), () => out(t('You stack chairs with the club president. They notice.'), { reputation: 2, energy: -1 }, { focus: ['club'], chain: club.go('lead', { known: 2 }, 2) })),
          opt('home', t('Head home'), () => out(t('You head home. You remain a friendly face at the meetings.'), { energy: 1 }, { focus: ['rest'], chain: club.end('member') })),
        ],
      }),
    },
    lead: {
      session: true,
      blocked: (s) => (s.clubs.length ? null : 'no-club'),
      event: scene('club-lead', t('A leadership opening'), ['social'], 'lecture', {
        followUp: true,
        odds: () => 0,
        narration: (s) => t`${clubName(s)} needs a new officer, and a few members have suggested you.`,
        choices: (s) => [
          opt('run', t('Run for the position'), ({ state, rng }) => {
            const p = clamp(0.3 + num(club.run(s), 'known') * 0.15 + state.stats.reputation / 250 + (hasTrait(state, 'charming') ? 0.1 : 0), 0.1, 0.9);
            if (rng.chance(p)) return out(t`You win the vote. ${clubName(state)} is now partly your responsibility.`, { reputation: 4, network: 2, stress: 2, happiness: 4 }, { focus: ['club', 'club'], mark: 'club-officer', chain: club.end('officer') }, { memory: t`You became an officer of ${clubName(state)}.`, tone: 'warm', highlight: true });
            return out(t('You lose the vote by a handful of hands. The winner thanks you anyway.'), { happiness: -2, reputation: 1 }, { chain: club.end('lost-election') });
          }),
          opt('support', t('Support another candidate'), () => out(t('You help someone else win. They owe you one.'), { network: 2, social: 1 }, { chain: club.end('supporter') })),
        ],
      }),
    },
  },
};

// ---- Part-time job --------------------------------------------------------------------------
export const hiring = steps('hiring');
const jobOf = (s: GameState) => JOBS[str(hiring.run(s), 'job')] ?? JOBS.campus!;

const hiringChain: ChainDef = {
  id: 'hiring',
  group: 'work',
  entry: ['interview'],
  cooldown: 8,
  maxSteps: 3,
  stages: {
    interview: {
      next: ['offer'],
      blocked: (s) => (s.job ? 'employed' : null),
      event: scene('job-interview', t('Job interview'), ['work'], 'store', {
        followUp: true,
        odds: () => 0,
        narration: (s) => t`The manager calls you in for an interview: ${jobOf(s).title}.`,
        choices: (s) => {
          const job = jobOf(s);
          const odds = (state: GameState, bonus: number) => clamp(0.5 + bonus + state.stats.reputation / 300 + Math.min(state.jobsHeld.length, 3) * 0.05, 0.2, 0.92);
          return [
            opt('ready', t('Prepare thoroughly'), ({ state, rng }) => rng.chance(odds(state, 0.15))
              ? out(t('You answer every question and ask a good one of your own.'), { energy: -1, stress: 1 }, { chain: hiring.go('offer', {}, 0) })
              : out(t`They hire someone else as ${job.title}.`, { happiness: -2, stress: 2 }, { chain: hiring.end('rejected') })),
            opt('casual', t('Just be yourself'), ({ state, rng }) => rng.chance(odds(state, hasTrait(state, 'charming') ? 0.15 : 0))
              ? out(t('The manager laughs at your joke and seems to like you.'), { stress: -1 }, { chain: hiring.go('offer', {}, 0) })
              : out(t('The interview is short and forgettable. You do not hear back.'), { happiness: -1 }, { chain: hiring.end('rejected') })),
          ];
        },
      }),
    },
    offer: {
      next: ['payday'],
      blocked: (s) => (s.job ? 'employed' : null),
      event: scene('job-offer', t('You’re hired'), ['work', 'money'], home, {
        followUp: true,
        odds: () => 0,
        narration: (s) => t`They offer you the job: ${jobOf(s).title}, ${dollars(jobOf(s).weekly)} a week.`,
        choices: (s) => {
          const job = jobOf(s);
          return [
            opt('accept', t('Accept the offer'), () => out(t`You get the job. ${dollars(job.weekly)} a week, and a schedule that now owns part of your life.`, { stress: 1, happiness: 3 }, { chain: hiring.go('payday', {}, 1) }, { job: { ...job }, memory: t`You started working as ${job.title}.`, tone: 'serious' })),
            opt('decline', t('Turn it down'), () => out(t('You look at the hours and decide to keep your time.'), { stress: -1 }, { chain: hiring.end('declined') })),
          ];
        },
      }),
    },
    payday: {
      blocked: (s, r) => (s.job?.id === str(r, 'job') ? null : 'left-job'),
      event: scene('payday', t('First paycheck'), ['money', 'work'], home, {
        followUp: true,
        odds: () => 0,
        narration: (s) => t`Your first paycheck as ${jobOf(s).title} has landed, along with a small training bonus.`,
        choices: () => [
          opt('save', t('Put it away'), () => out(t('You move the bonus into savings and feel briefly like an adult.'), { money: 60, stress: -2 }, { chain: hiring.end('saved') })),
          opt('treat', t('Treat yourself'), () => out(t('You buy the good groceries and a dessert you did not need.'), { money: 10, happiness: 4 }, { chain: hiring.end('spent') })),
        ],
      }),
    },
  },
};

// ---- Overspending ---------------------------------------------------------------------------
export const overspend = steps('overspend');

const overspendChain: ChainDef = {
  id: 'overspend',
  group: 'money',
  entry: ['low'],
  cooldown: 12,
  maxSteps: 3,
  stages: {
    low: {
      next: ['bill'],
      blocked: (s) => (s.money > 400 ? 'recovered' : null),
      event: scene('low-balance', t('Low balance'), ['money'], home, {
        followUp: true,
        odds: () => 0,
        narration: (s) => t`After your recent spending, your account is down to ${dollars(s.money)}. A bill is due soon.`,
        choices: () => [
          opt('cut', t('Cut back hard'), ({ rng }) => rng.chance(0.65)
            ? out(t('You cancel two subscriptions and cook every meal. The numbers stabilize.'), { money: 50, happiness: -1 }, { chain: overspend.end('stabilized') })
            : out(t('You cut back, but not quite enough.'), { money: 20, stress: 2 }, { chain: overspend.go('bill') })),
          opt('earn', t('Find quick money'), ({ state }) => out(t('You pick up whatever work you can find this week.'), { money: state.job ? 0 : 70, energy: -3 }, { focus: state.job ? ['shift'] : [], chain: overspend.end('earned') })),
          opt('ignore', t('Stop looking at the app'), () => out(t('You delete the banking app. The balance remains.'), { stress: -1 }, { chain: overspend.go('bill', {}, 0) }), { wild: true }),
        ],
      }),
    },
    bill: {
      next: ['fees'],
      event: scene('missed-bill', t('A missed payment'), ['money'], home, {
        followUp: true,
        odds: () => 0,
        narration: () => t('A payment bounced. The notice gives you three days to fix it.'),
        choices: (s) => [
          opt('pay', t('Pay it now'), () => out(t('You pay the bill and the late fee. It hurts, but it is done.'), { money: -90, stress: 1 }, { chain: overspend.end('paid') }), { disabled: (st) => (st.money < 90 ? t('You cannot afford it.') : null) }),
          opt('plan', t('Ask for a payment plan'), ({ rng }) => rng.chance(0.55)
            ? out(t('A tired clerk agrees to split the bill into two payments.'), { money: -45, stress: 1 }, { chain: overspend.end('arranged') })
            : out(t('The clerk says the system does not allow it.'), { stress: 3 }, { chain: overspend.go('fees') })),
          opt('later', s.money < 90 ? t('Wait until payday') : t('Put it off'), () => out(t('You wait. The fees do not.'), { stress: 2 }, { chain: overspend.go('fees', {}, 0) })),
        ],
      }),
    },
    fees: {
      event: scene('late-fees', t('Late fees'), ['money'], 'office', {
        followUp: true,
        odds: () => 0,
        narration: () => t('The unpaid bill has grown fees, and your account has been flagged.'),
        choices: () => [
          opt('debt', t('Put it on credit'), () => out(t('You move the balance onto credit. Future you will be handling this.'), { debt: 160, stress: 3 }, { mark: 'missed-payment', chain: overspend.end('debt') }, { memory: t('A missed payment turned into debt.'), tone: 'brutal' }), { serious: true }),
          opt('sell', t('Sell something you own'), () => out(t('You sell your spare electronics to cover it.'), { money: -40, happiness: -3, stress: 1 }, { mark: 'missed-payment', chain: overspend.end('sold') })),
        ],
      }),
    },
  },
};

export const LIFE_CHAINS: ChainDef[] = [slumpChain, allnighterChain, researchChain, friendshipChain, clubChain, hiringChain, overspendChain];
