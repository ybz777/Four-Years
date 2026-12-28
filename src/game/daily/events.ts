import { t } from '../../i18n/text';
import type { Outcome } from '../events/types';
import { JOBS } from '../jobs';
import { majorById } from '../majors';
import { INTEREST_LABEL, MAX_CONTACTS, MAX_NPCS, npcFirst } from '../npc/generate';
import type { MeetPlace, Npc } from '../npc/types';
import { contacts, meetSomeone, npcs } from '../npc/world';
import { clamp, type Rng } from '../rng';
import { dollars } from '../text';
import { hasTrait } from '../traits';
import type { GameState } from '../types';
import { absences, available, castNpcOf, home, inSession, marked, peers, sceneNpc, variant, type DailyEvent } from './state';
import { course, exams, grade, opt, out, says, scene, warmth } from './kit';
import { careerFair } from './careerChain';
import { canStart, chainEvents } from './chains';
import { hiring } from './lifeChains';
import './triggers';
import { seasonFor } from '../locations';

const session = (s: GameState) => inSession(s);
const luck = (s: GameState) => s.character.luck / 100;

function someone(state: GameState, rng: Rng, filter: (npc: Npc) => boolean = () => true, generated = false) {
  const pool = peers(state, { generated }).filter(filter);
  const recent = state.daily?.featured ?? [];
  const fresh = pool.filter((npc) => !recent.includes(npc.id));
  const from = fresh.length ? fresh : pool;
  return from.length ? { npc: rng.pick(from).id } : null;
}

function castScene(state: GameState, role: 'roommate' | 'friend' | 'mentor') {
  const npc = castNpcOf(state, role);
  return available(state, npc) ? { npc: npc.id } : null;
}

function studyOutcome(s: GameState, rng: Rng, intensity: number): Outcome {
  const focus = Array.from({ length: intensity }, () => 'study' as const);
  if (s.stats.energy < 28 && rng.chance(0.55)) {
    return out(t('You open the notes. You wake up on top of them. One page stuck to your face and, somehow, to your memory.'), { termScore: 0.4, energy: -2, stress: 3 }, { focus: ['study'] });
  }
  if (s.stats.stress > 65 && rng.chance(0.5)) {
    return out(t('For once the work quiets your head. The pile gets smaller, and so does the dread.'), { termScore: 1.2 * intensity, energy: -3, stress: -4 }, { focus });
  }
  if (rng.chance(0.18 + luck(s))) {
    return out(t('Something clicks around midnight. The whole unit suddenly makes sense.'), { termScore: 1.6 * intensity, energy: -3, happiness: 3 }, { focus });
  }
  return out(t('You grind through it. Nothing about it is glamorous, and most of it stays in your head.'), { termScore: 0.9 * intensity, energy: -3, stress: 2 }, { focus });
}

function skipOutcome(s: GameState, rng: Rng): Outcome {
  const prior = absences(s);
  const quiz = 0.28 + prior * 0.1 + (exams(s) ? 0.15 : 0);
  if (rng.chance(quiz)) {
    const score = rng.int(30, 58);
    return out(t`You skipped ${course(s)}.\n\nYour professor held an unexpected quiz. You received ${score}/100.`, { termScore: -2.2, stress: 6, energy: 3 }, { skip: true, focus: ['rest'] });
  }
  if (rng.chance(0.2)) {
    return out(t`You skipped ${course(s)}. A classmate texts that the professor cancelled after five minutes. You have never felt more correct.`, { happiness: 4, stress: -3, energy: 3 }, { skip: true, focus: ['rest'] });
  }
  return out(t`You skipped ${course(s)}. The extra sleep is wonderful. The empty page in your notes can wait until later.`, { energy: 4, stress: -3, happiness: 1 }, { skip: true, focus: ['rest'] });
}

export function meetPlace(s: GameState): MeetPlace {
  const places: MeetPlace[] = inSession(s) ? ['class', 'campus', 'club', 'dorm'] : ['campus', 'mutual'];
  if (s.job) places.push('work');
  return places[(s.weeksLived + s.seed) % places.length]!;
}

export function newPerson(s: GameState, rng: Rng, place: MeetPlace) {
  if (contacts(s).length >= MAX_CONTACTS || npcs(s).length >= MAX_NPCS) return null;
  const npc = meetSomeone(s, rng, place, false);
  return npc ? { npc: npc.id } : null;
}

function waitingThread(s: GameState) {
  return s.phone.threads.find((th) => {
    if (th.members.length !== 1 || !th.awaiting) return false;
    const npc = s.world.npcs[th.members[0]!];
    const last = th.messages[th.messages.length - 1];
    return Boolean(npc && !npc.gone && npc.cast !== 'interest' && npc.cast !== 'mentor' && last?.from === 'npc');
  });
}

function pendingInvite(s: GameState) {
  return s.phone.invites.find((i) => i.status === 'pending' && s.world.npcs[i.npc] && !s.world.npcs[i.npc]!.gone);
}

function greeting(npc: Npc): string {
  switch (npc.voice) {
    case 'upbeat': return t('Oh my god, hi! Is this seat taken?');
    case 'dry': return t('You look like you also regret being awake.');
    case 'warm': return t('Hey. Mind if I join you?');
    case 'anxious': return t('Sorry, is anyone sitting here? I can go.');
    case 'formal': return t('Hello. I believe we have crossed paths before.');
    case 'blunt': return t('I’m sitting here.');
    default: return t('Quick question: do you know where anything is?');
  }
}

function reaction(npc: Npc, good: boolean): string {
  const name = npcFirst(npc);
  if (!good) return t`${name} checks the time twice and leaves early.`;
  switch (npc.voice) {
    case 'upbeat': return t`${name} talks the whole time and somehow makes you feel included in every story.`;
    case 'dry': return t`${name} makes one dry joke that you will be thinking about all week.`;
    case 'warm': return t`${name} remembers something small you said last time.`;
    case 'anxious': return t`${name} relaxes halfway through and laughs at your worst joke.`;
    case 'formal': return t`${name} turns out to be much funnier off the clock.`;
    case 'blunt': return t`${name} tells you exactly what is wrong with your week. It helps.`;
    default: return t`${name} invents a game with the sugar packets. You lose.`;
  }
}

export const DAILY_EVENTS: DailyEvent[] = [
  // ---- Classes ---------------------------------------------------------------------------
  scene('late', t('Twenty minutes'), ['academic'], home, {
    variants: 5,
    pickVariant: (s, rng) => {
      const season = seasonFor(s.time.term, s.time.week);
      if (season === 'winter' && rng.chance(0.6)) return 2;
      if (s.time.week <= 6 && rng.chance(0.5)) return 3;
      if (exams(s) && rng.chance(0.5)) return 4;
      return rng.int(0, 1);
    },
    odds: (s) => (session(s) ? 2 + (s.stats.energy < 40 ? 1.2 : 0) + (hasTrait(s, 'night-owl') ? 0.6 : 0) : 0),
    narration: (s) => [
      t`You wake up late. ${course(s)} starts in twenty minutes, and your alarm has apparently resigned.`,
      t`Rain hammers the window. ${course(s)} is across campus, and the bed is making a very persuasive argument.`,
      t`Snow has buried the path to ${course(s)}. Your blanket is the only warm thing in the county.`,
      t`It is early in the term and ${course(s)} is still reviewing the syllabus. You are very tempted to stay in bed.`,
      t`Exam season has flattened you. ${course(s)} starts soon, and you are negotiating with your pillow.`,
    ][variant(s)]!,
    choices: () => [
      opt('rush', t('Sprint to class'), ({ state, rng }) => {
        if (rng.chance(state.stats.energy < 30 ? 0.4 : 0.15)) {
          return out(t('You arrive twelve minutes late and the door squeaks like a horror film. The professor pauses. Everyone looks.'), { termScore: 0.3, stress: 3, energy: -2, reputation: -1 }, { focus: ['study'] });
        }
        return out(t('You slide into a seat as the slides come up. The lecture covers exactly what you were confused about.'), { termScore: 1, energy: -2, stress: 1 }, { focus: ['study'] });
      }),
      opt('skip', t('Go back to sleep'), ({ state, rng }) => skipOutcome(state, rng)),
      opt('notes', t('Ask a classmate for notes'), ({ state, rng }) => {
        if (rng.chance(0.35 + state.stats.social / 200)) {
          return out(t('A classmate sends color-coded notes better than anything you have ever written.'), { termScore: 0.6, energy: 2, social: 1 }, { skip: true, focus: ['study'] });
        }
        return out(t('The notes you receive say “see slides” and include a drawing of a horse.'), { termScore: -0.8, stress: 2 }, { skip: true });
      }),
    ],
  }),

  scene('exam', t('Exam tomorrow'), ['academic'], 'library', {
    variants: 5,
    pickVariant: (s, rng) => {
      if (s.time.focus === 'finals' && rng.chance(0.6)) return 2;
      if (s.time.focus === 'midterm' && rng.chance(0.5)) return 3;
      if (s.termScore < 65 && rng.chance(0.6)) return 4;
      return rng.int(0, 1);
    },
    odds: (s) => (session(s) ? (exams(s) ? 3 : 0.9) + (s.termScore < 65 ? 0.8 : 0) : 0),
    narration: (s) => {
      const exam = majorById(s.character.majorId).exam;
      return [
        t`Tomorrow is ${exam}. Your notes end abruptly at a doodle of a cat.`,
        t`The group chat is panicking about ${exam}. Someone has already started praying to the curve.`,
        t`Finals week. ${course(s)} has saved its worst for last, and the library is out of chairs.`,
        t`Midterms are here. The ${course(s)} study guide is nine pages long and somehow incomplete.`,
        t`Your ${course(s)} grade is hanging by a thread, and tomorrow’s exam is the thread.`,
      ][variant(s)]!;
    },
    choices: (s) => {
      const list = [
        opt('cram', t('Cram all night'), ({ state, rng }) => {
          const score = grade(state, rng, 6);
          return out(t`You cram until the birds start. You score ${score}/100 and feel like a haunted house.`, { termScore: (score - state.termScore) / 8, energy: -6, stress: 4, health: -1 }, { focus: ['study', 'study'] });
        }),
        opt('sleep', t('Review once and sleep'), ({ state, rng }) => {
          const score = grade(state, rng, 2);
          return out(t`You review the main ideas and go to bed. You score ${score}/100 with a clear head.`, { termScore: (score - state.termScore) / 8, energy: 2, stress: -2 }, { focus: ['study', 'rest'] });
        }),
        opt('wing', t('Wing it'), ({ state, rng }) => {
          const score = grade(state, rng, -8);
          return out(t`You walk in on confidence alone. You score ${score}/100.`, { termScore: (score - state.termScore) / 7, stress: score < 60 ? 5 : -2, happiness: 1 }, { focus: ['hobby'] });
        }, { wild: true }),
      ];
      if (s.stats.social > 35) {
        list.splice(2, 0, opt('group', t('Join a study group'), ({ state, rng }) => {
          const score = grade(state, rng, 4);
          return out(t`The study group is half studying and half snacks. You score ${score}/100.`, { termScore: (score - state.termScore) / 8, social: 2, energy: -2 }, { focus: ['study', 'study'] });
        }));
      }
      return list;
    },
  }),

  scene('assignment', t('Due Friday'), ['academic'], 'library', {
    variants: 4,
    odds: (s) => (session(s) ? 1.2 : 0),
    narration: (s) => [
      t`Your ${course(s)} professor assigns ${majorById(s.character.majorId).project}. It is due Friday.`,
      t`A ${course(s)} assignment appears in the portal with no warning and a very confident rubric.`,
      t`Your ${course(s)} professor moves a deadline up by two days and calls it “a small adjustment.”`,
      t`A ${course(s)} reading response is due. You have read the title and the author’s biography.`,
    ][variant(s)]!,
    choices: () => [
      opt('early', t('Start tonight'), ({ state, rng }) => studyOutcome(state, rng, 2)),
      opt('lastminute', t('Do it the night before'), ({ state, rng }) => {
        if (rng.chance(0.3 + luck(state))) return out(t('Panic turns out to be an excellent writing partner. You submit at 11:58 and get praise.'), { termScore: 1.2, energy: -3, happiness: 2 }, { focus: ['study'] });
        return out(t('The portal freezes at 11:57. You submit late, sweating through your shirt.'), { termScore: -1.4, stress: 5, energy: -3 }, { focus: ['study'] });
      }),
      opt('extension', t('Ask for an extension'), ({ state, rng }) => {
        const ok = absences(state) < 2 && rng.chance(0.55);
        return ok
          ? out(t('Your professor grants three extra days. You use two of them productively.'), { termScore: 0.8, stress: -3 }, { focus: ['study'] })
          : out(t('The reply is one line: “Deadlines are deadlines.”'), { termScore: -0.6, stress: 4 }, { focus: ['study'] });
      }),
    ],
  }),

  scene('absence', t('An email from your professor'), ['academic'], 'office', {
    odds: (s) => (session(s) && absences(s) >= 3 ? 8 : 0),
    narration: (s) => t`Your ${course(s)} professor has noticed your empty seat. The email asks you to come to office hours.`,
    speaker: (s) => says(castNpcOf(s, 'mentor'), t('I would like to understand what is going on.')),
    choices: () => [
      opt('honest', t('Be honest about the semester'), ({ state, rng }) => {
        const npc = castNpcOf(state, 'mentor');
        if (rng.chance(warmth(npc))) return out(t('Your professor listens and offers a catch-up plan. You leave with a list and a little hope.'), { termScore: 1.5, stress: -3 }, { focus: ['study', 'study'], forgive: true, bond: { npc: npc.id, affection: 3, trust: 3 } });
        return out(t('Your professor nods politely and reminds you that the attendance policy is on page two.'), { termScore: -0.5, stress: 3 }, { focus: ['study'], forgive: true });
      }, { serious: true }),
      opt('promise', t('Promise to show up from now on'), () => out(t('You promise. For the rest of the week you sit in the front row like a reformed criminal.'), { termScore: 0.8, energy: -2, stress: 2 }, { focus: ['study', 'study'], forgive: true })),
      opt('ignore', t('Ignore the email'), ({ state }) => out(t('You archive the email. The problem does not archive itself.'), { termScore: -2, stress: 4, reputation: -2 }, { forgive: true, mark: 'ignored-professor', bond: { npc: castNpcOf(state, 'mentor').id, affection: -4, trust: -3 } }), { wild: true }),
    ],
  }),

  scene('opportunity', t('A word after class'), ['career', 'academic'], 'office', {
    odds: (s) => (session(s) && s.termScore >= 72 && !marked(s, 'ignored-professor') ? 0.9 + (s.termScore > 85 ? 0.8 : 0) : 0),
    cast: (s) => castScene(s, 'mentor'),
    narration: (s) => t`${npcFirst(sceneNpc(s))} stops you after class. There is an opening on a small project, and your name came up.`,
    speaker: (s) => says(sceneNpc(s), t('It is extra work. It is also the kind of work people remember.')),
    choices: (s) => {
      const npc = sceneNpc(s);
      return [
        opt('take', t('Take it on'), ({ state, rng }) => {
          if (state.stats.energy < 35 && rng.chance(0.5)) return out(t('You say yes and immediately regret having a calendar. The work gets done, barely.'), { skills: 1.5, energy: -5, stress: 5, termScore: -0.8 }, { focus: ['project', 'project'], bond: { npc: npc.id, affection: 2, trust: 1 } });
          return out(t('The project is hard and interesting. Your name ends up on something real.'), { skills: 2.5, network: 2, energy: -3, stress: 2 }, { focus: ['project', 'project'], bond: { npc: npc.id, affection: 4, trust: 4, memory: t('You took on the project they offered.'), kind: 'helped' } }, { recommendations: 1, memory: t('A professor trusted you with real work.'), tone: 'warm' });
        }),
        opt('later', t('Ask about next semester'), () => out(t('They say the door stays open. You hope that is true.'), { stress: -1 }, { bond: { npc: npc.id, affection: 0.5, trust: 0.5 } })),
        opt('pass', t('Turn it down'), () => out(t('You protect your evenings. The opportunity goes to someone who raised their hand faster.'), { energy: 2, stress: -2 }, { focus: ['rest'], bond: { npc: npc.id, affection: -1 } })),
      ];
    },
  }),

  scene('grades', t('The portal'), ['academic'], 'library', {
    odds: (s) => (session(s) && s.termScore < 64 ? 2.5 : 0),
    narration: (s) => s.probation
      ? t('Academic probation makes every grade feel like a verdict. This week’s numbers are not helping.')
      : t('You check your grades and close the tab. Then you open it again, in case it was a glitch.'),
    choices: () => [
      opt('tutor', t('Go to the tutoring center'), ({ rng }) => rng.chance(0.75)
        ? out(t('A patient tutor explains in ten minutes what the lecture failed to explain in three weeks.'), { termScore: 2.2, stress: -3, energy: -2 }, { focus: ['study', 'study'] })
        : out(t('The tutoring center is packed. You wait an hour and leave with a pamphlet.'), { termScore: 0.4, stress: 2 }, { focus: ['study'] })),
      opt('alone', t('Lock yourself in the library'), ({ state, rng }) => studyOutcome(state, rng, 3)),
      opt('avoid', t('Stop checking the portal'), () => out(t('Out of sight, out of mind. The grades continue to exist without your supervision.'), { termScore: -1.2, stress: -2, happiness: 1 }, { focus: ['hobby'] })),
    ],
  }),

  // ---- People ----------------------------------------------------------------------------
  scene('meet', t('Someone new'), ['social'], (s) => {
    const place = s.daily?.scene?.npc ? sceneNpc(s).metAt : 'campus';
    return place === 'class' ? 'lecture' : place === 'dorm' ? home(s) : place === 'work' ? 'store' : 'quad';
  }, {
    odds: (s) => {
      const known = contacts(s).filter((n) => !n.cast).length;
      return known < 2 ? 3.2 : known < 8 ? 1.6 : known < 12 ? 0.8 : 0.3;
    },
    cast: (s, rng) => newPerson(s, rng, meetPlace(s)),
    narration: (s) => {
      const npc = sceneNpc(s);
      const name = npcFirst(npc);
      switch (npc.metAt) {
        case 'class': return t`The only open seat is next to ${name}, who is already unpacking three highlighters.`;
        case 'dorm': return t`${name} is in the hallway holding a laundry basket and a look of mild defeat.`;
        case 'work': return t`A new coworker, ${name}, is trying to figure out the register.`;
        case 'club': return t`At a club table, ${name} is the only other person who stayed past the free pizza.`;
        case 'party': return t`On the edge of the party, ${name} is guarding the snack table.`;
        default: return t`You and ${name} reach for the last clean table at the same moment.`;
      }
    },
    speaker: (s) => says(sceneNpc(s), greeting(sceneNpc(s))),
    choices: (s) => {
      const npc = sceneNpc(s);
      const name = npcFirst(npc);
      const interest = INTEREST_LABEL[npc.interests[0]!];
      return [
        opt('chat', t('Start a conversation'), ({ rng }) => {
          if (rng.chance(warmth(npc) + 0.2)) {
            return out(t`You and ${name} end up talking about ${interest} for an hour. You trade numbers before leaving.`, { social: 3, happiness: 3, stress: -1 }, { meet: npc.id, bond: { npc: npc.id, affection: 8, trust: 4, reveal: true } });
          }
          return out(t`The conversation is polite and a little stiff. ${name} gives you their number anyway.`, { social: 1 }, { meet: npc.id, bond: { npc: npc.id, affection: 2, trust: 1 } });
        }),
        opt('joke', t('Open with a joke'), ({ rng }) => {
          const p = clamp(0.3 + npc.personality.humor / 150, 0.2, 0.9);
          if (rng.chance(p)) return out(t`${name} laughs hard enough to turn heads. That is how you get a new friend.`, { social: 3, happiness: 4 }, { meet: npc.id, bond: { npc: npc.id, affection: 10, trust: 3, reveal: true } });
          return out(t`The joke lands in total silence. ${name} smiles the way people smile at a fire drill.`, { happiness: -2, stress: 2 });
        }, { wild: true }),
        opt('nod', t('Nod and keep to yourself'), () => out(t('You exchange a nod. The moment passes, and you get your quiet back.'), { energy: 1, stress: -1 })),
      ];
    },
  }),

  scene('hangout', t('A free evening'), ['social', 'warm'], (s) => (variant(s) === 3 ? 'quad' : variant(s) === 4 ? 'dining' : 'cafe'), {
    variants: 5,
    pickVariant: (s, rng) => {
      const season = seasonFor(s.time.term, s.time.week);
      if (season !== 'winter' && rng.chance(0.25)) return 3;
      if (season === 'winter' && rng.chance(0.35)) return 4;
      return rng.int(0, 2);
    },
    odds: (s) => (peers(s).length ? 1.5 + (s.stats.social < 35 ? 0.8 : 0) : 0),
    cast: (s, rng) => someone(s, rng, (n) => n.bond.affection > -5),
    narration: (s) => {
      const npc = sceneNpc(s);
      const name = npcFirst(npc);
      const interest = INTEREST_LABEL[npc.interests[0]!];
      if (npc.mood < -10) return t`${name} asks if you want to get food. They sound like they need the company.`;
      if (variant(s) === 0) return t`${name} wants to drag you into ${interest} tonight.`;
      if (variant(s) === 1) return t`${name} has discovered a cheap place to eat and refuses to go alone.`;
      if (variant(s) === 3) return t`${name} has claimed a sunny patch of grass on the quad and wants company.`;
      if (variant(s) === 4) return t`It is freezing outside, so ${name} suggests hiding in the dining hall with hot chocolate.`;
      return t`${name} is bored and has decided that this is your problem.`;
    },
    speaker: (s) => {
      const npc = sceneNpc(s);
      return says(npc, npc.mood < -10 ? t('I could use a distraction.') : npc.personality.introversion > 60 ? t('Just us, somewhere quiet?') : t('Come on. It’ll be fun.'));
    },
    choices: (s) => {
      const npc = sceneNpc(s);
      const name = npcFirst(npc);
      return [
        opt('go', t`Go with ${name}`, ({ rng }) => {
          const good = rng.chance(warmth(npc) + 0.15);
          return out(reaction(npc, good), good ? { happiness: 4, social: 2, stress: -2 } : { happiness: -1, stress: 1 }, {
            with: npc.id,
            bond: { npc: npc.id, affection: good ? 4 : 0.5, trust: good ? 2 : 0, reveal: good, memory: good ? t('You spent an easy evening together.') : undefined, kind: 'hangout' },
          });
        }),
        opt('cheap', t('Suggest something free'), ({ rng }) => {
          const good = npc.budget < 120 || rng.chance(warmth(npc));
          return out(good ? t`You and ${name} walk around for two hours and spend nothing. It is the best part of the week.` : t`${name} wanted a real night out and spends the walk looking at their phone.`, { happiness: good ? 3 : 0, social: 1 }, { bond: { npc: npc.id, affection: good ? 3 : -1, trust: good ? 2 : 0 } });
        }),
        opt('stay', t('Stay in'), () => out(t('You send your regrets and enjoy a quiet night. Your phone stays face down.'), { energy: 2, stress: -1 }, { focus: ['rest'], bond: { npc: npc.id, affection: npc.personality.empathy > 60 ? -0.5 : -2 } })),
      ];
    },
  }),

  scene('text', t('Your phone buzzes'), ['social'], home, {
    odds: (s) => (waitingThread(s) ? 3 : 0),
    cast: (s) => {
      const th = waitingThread(s);
      return th ? { npc: th.members[0]! } : null;
    },
    narration: (s) => t`A message from ${npcFirst(sceneNpc(s))} is sitting unanswered on your lock screen.`,
    speaker: (s) => {
      const npc = sceneNpc(s);
      const th = s.phone.threads.find((item) => item.members.length === 1 && item.members[0] === npc.id);
      const last = th ? [...th.messages].reverse().find((m) => m.from === 'npc') : undefined;
      return says(npc, last?.text ?? t('you alive'));
    },
    choices: (s) => {
      const npc = sceneNpc(s);
      const name = npcFirst(npc);
      const list = [
        opt('reply', t('Write back'), () => out(t`You answer ${name}. The conversation wanders for an hour.`, { social: 2, happiness: 2 }, { reply: { npc: npc.id, line: 'answer' }, bond: { npc: npc.id, affection: 2, trust: 1 } })),
      ];
      if (available(s, npc)) {
        list.push(opt('see', t('Offer to meet up'), ({ rng }) => rng.chance(warmth(npc) + 0.2)
          ? out(t`${name} is free. You meet for coffee and talk until the place closes.`, { happiness: 4, social: 2 }, { with: npc.id, reply: { npc: npc.id, line: 'hi' }, bond: { npc: npc.id, affection: 4, trust: 2, reveal: true } })
          : out(t`${name} cancels at the last minute. You drink the coffee alone.`, { happiness: -2, money: -5 }, { reply: { npc: npc.id, line: 'hi' }, bond: { npc: npc.id, affection: 0, trust: -2 } })));
      }
      list.push(opt('read', t('Leave it on read'), () => out(t('You will answer later. Later has a way of not arriving.'), { energy: 1 }, { bond: { npc: npc.id, affection: -2, trust: -1, slight: true, memory: t`You left ${name} on read.`, kind: 'ignored' } })));
      return list;
    },
  }),

  scene('invite', t('An invitation'), ['social'], home, {
    odds: (s) => (pendingInvite(s) ? 4 : 0),
    cast: (s) => {
      const invite = pendingInvite(s);
      return invite ? { npc: invite.npc, invite: invite.id } : null;
    },
    narration: (s) => t`${npcFirst(sceneNpc(s))} wants to make plans this week.`,
    speaker: (s) => {
      const invite = s.phone.invites.find((i) => i.id === s.daily?.scene?.invite);
      return says(sceneNpc(s), invite?.what ?? t('want to get out for a bit?'));
    },
    choices: (s) => {
      const npc = sceneNpc(s);
      const name = npcFirst(npc);
      const id = s.daily?.scene?.invite ?? -1;
      return [
        opt('accept', t('Say yes'), ({ rng }) => {
          const good = rng.chance(warmth(npc) + 0.2);
          return out(reaction(npc, good), { happiness: good ? 4 : 1, social: 2 }, { invite: { id, accept: true }, with: npc.id });
        }),
        opt('decline', t('Say no'), () => out(t`You tell ${name} you can’t make it.`, { energy: 1 }, { invite: { id, accept: false } })),
      ];
    },
  }),

  scene('party', t('Party tonight'), ['social'], home, {
    variants: 5,
    cooldown: 5,
    pickVariant: (s, rng) => {
      const season = seasonFor(s.time.term, s.time.week);
      if (season === 'fall' && s.time.week >= 6 && rng.chance(0.6)) return 2;
      if (season === 'winter' && rng.chance(0.6)) return 3;
      if ((season === 'spring' || season === 'summer') && rng.chance(0.5)) return 4;
      return rng.int(0, 1);
    },
    odds: (s) => (session(s) ? 1.3 + (hasTrait(s, 'impulsive') ? 0.5 : 0) : 0.4),
    cast: (s, rng) => {
      const roommate = castNpcOf(s, 'roommate');
      const others = someone(s, rng, (n) => n.personality.sociability > 40);
      if (available(s, roommate) && (!others || rng.chance(0.4))) return { npc: roommate.id };
      return others;
    },
    narration: (s) => {
      const name = npcFirst(sceneNpc(s));
      return [
        t`${name} leans into your doorway. There is a party tonight, and attendance is apparently mandatory.`,
        t`${name} has heard about a rooftop thing. The details are vague and the enthusiasm is not.`,
        t`${name} is already wearing a costume. Tonight is a costume party, and you have nothing prepared.`,
        t`${name} is organizing a winter party in a basement with one space heater and forty people.`,
        t`${name} has found an outdoor party by the harbor. Someone is bringing a speaker the size of a fridge.`,
      ][variant(s)]!;
    },
    speaker: (s) => says(sceneNpc(s), sceneNpc(s).personality.impulsiveness > 55 ? t('Shoes on. We’re leaving in five.') : t('Want to come? No pressure. Some pressure.')),
    choices: (s) => {
      const npc = sceneNpc(s);
      return [
        opt('go', t('Go to the party'), () => out(t('You follow the music up a staircase that was not built for this many people.'), { social: 2, happiness: 2 }, { focus: ['party'], with: npc.id, next: 'daily-party-night' })),
        opt('hour', t('Go for one hour'), ({ rng }) => rng.chance(0.5)
          ? out(t('You stay exactly one hour and leave before anything gets weird. A personal record.'), { social: 2, happiness: 2 }, { focus: ['party'], bond: { npc: npc.id, affection: 1.5 } })
          : out(t('One hour becomes four. You do not remember agreeing to this.'), { social: 3, happiness: 2, energy: -4 }, { focus: ['party'], bond: { npc: npc.id, affection: 2 } })),
        opt('skip', t('Stay home'), () => out(t('You stay in. The building is quiet, and for once so is your head.'), { energy: 2, stress: -2 }, { focus: ['rest'], bond: { npc: npc.id, affection: -1 } })),
      ];
    },
  }),

  scene('party-night', t('Inside the party'), ['social'], 'party', {
    followUp: true,
    variants: 4,
    odds: () => 0,
    narration: (s) => [
      t('The music is loud enough to rearrange your thoughts. Someone is handing out drinks in mismatched mugs.'),
      t('A stranger is explaining their startup to a lamp. The kitchen is the only place you can hear yourself.'),
      t('A board game tournament has broken out in the living room and is being taken extremely seriously.'),
      t('The playlist has died and a stranger with a guitar has seized the opportunity.'),
    ][variant(s)]!,
    choices: (s) => {
      const npc = sceneNpc(s);
      const name = npcFirst(npc);
      return [
        opt('mingle', t('Meet new people'), ({ state, rng }) => {
          if (contacts(state).length < MAX_CONTACTS && npcs(state).length < MAX_NPCS && rng.chance(0.65)) {
            return out(t('You strike up a conversation by the snacks.'), { social: 2 }, { next: 'daily-meet' });
          }
          return out(t('You talk to six people and remember none of their names. It was still fun.'), { social: 3, happiness: 2 });
        }),
        opt('dance', t('Dance like nobody is filming'), ({ rng }) => rng.chance(0.7)
          ? out(t('You dance badly and with total commitment. People cheer.'), { happiness: 5, social: 2, reputation: 1, energy: -2 }, { bond: { npc: npc.id, affection: 2 } })
          : out(t('Someone was filming. The video has a caption by morning.'), { happiness: -2, reputation: -2, stress: 2 }), { wild: true }),
        opt('leave', t`Head home with ${name}`, () => out(t`You and ${name} walk home sharing fries and reviewing everyone’s outfits.`, { happiness: 3, stress: -2 }, { bond: { npc: npc.id, affection: 3, trust: 2, memory: t('You walked home together after a party.'), kind: 'hangout' } })),
      ];
    },
  }),

  scene('favor', t('A favor'), ['social'], 'quad', {
    variants: 2,
    odds: (s) => (peers(s).some((n) => n.bond.affection > 10) ? 1 : 0),
    cast: (s, rng) => someone(s, rng, (n) => n.bond.affection > 10),
    narration: (s) => {
      const npc = sceneNpc(s);
      const name = npcFirst(npc);
      if (npc.budget < 90) return t`${name} is short on money until payday and asks if you can lend ${dollars(40)}.`;
      return variant(s) === 0
        ? t`${name} needs help moving a secondhand couch up three flights of stairs.`
        : t`${name} is drowning in an assignment and asks you to look it over.`;
    },
    choices: (s) => {
      const npc = sceneNpc(s);
      const name = npcFirst(npc);
      if (npc.budget < 90) {
        return [
          opt('lend', t('Lend the money'), ({ rng }) => rng.chance(npc.personality.reliability / 100)
            ? out(t`${name} pays you back on Friday with a coffee on top.`, { happiness: 2 }, { bond: { npc: npc.id, affection: 4, trust: 4, memory: t`You helped ${name} out with money.`, kind: 'helped' } })
            : out(t`Friday comes and goes. ${name} has not mentioned the money.`, { money: -40, stress: 2 }, { mark: `owed:${npc.id}`, bond: { npc: npc.id, affection: 1, trust: -5, memory: t`${name} still owes you money.`, kind: 'broken' } })),
          opt('refuse', t('Say you can’t'), () => out(t`${name} says it’s fine. It sounds mostly fine.`, {}, { bond: { npc: npc.id, affection: -2 } })),
        ];
      }
      return [
        opt('help', t('Help out'), () => out(t`It takes the whole afternoon. ${name} buys you dinner afterward and swears eternal loyalty.`, { happiness: 3, energy: -3 }, { with: npc.id, bond: { npc: npc.id, affection: 5, trust: 4, memory: t`You helped ${name} when they asked.`, kind: 'helped' } })),
        opt('later', t('Offer to help tomorrow'), ({ rng }) => rng.chance(0.6)
          ? out(t('Tomorrow works. You help, and nobody holds the delay against you.'), { happiness: 1, energy: -1 }, { bond: { npc: npc.id, affection: 2, trust: 1 } })
          : out(t`By tomorrow ${name} has handled it alone and mentions that twice.`, { stress: 1 }, { bond: { npc: npc.id, affection: -1.5, trust: -1 } })),
        opt('refuse', t('Say you’re busy'), () => out(t('You keep your afternoon. The friendship takes a small dent.'), { energy: 1 }, { bond: { npc: npc.id, affection: -3, trust: -1, slight: true } })),
      ];
    },
  }),

  scene('friction', t('Something’s off'), ['social'], 'dining', {
    odds: (s) => (peers(s).some((n) => n.bond.slights > 1 || n.bond.affection < 0) ? 1.5 : 0),
    cast: (s, rng) => someone(s, rng, (n) => n.bond.slights > 1 || n.bond.affection < 0),
    narration: (s) => {
      const npc = sceneNpc(s);
      const name = npcFirst(npc);
      return marked(s, `owed:${npc.id}`)
        ? t`${name} still owes you money and has just bought new headphones.`
        : t`${name} has been short with you lately. Today they sit at the other end of the table.`;
    },
    speaker: (s) => {
      const npc = sceneNpc(s);
      return says(npc, npc.personality.confidence > 55 ? t('What? I’m fine.') : t('It’s nothing. Forget it.'));
    },
    choices: (s) => {
      const npc = sceneNpc(s);
      const name = npcFirst(npc);
      return [
        opt('talk', t('Ask what’s wrong'), ({ rng }) => rng.chance(warmth(npc) + 0.15)
          ? out(t`It was a misunderstanding. ${name} thought you were avoiding them. You both laugh about it.`, { stress: -3, happiness: 3 }, { bond: { npc: npc.id, affection: 5, trust: 4, memory: t('You cleared the air.'), kind: 'favor' } })
          : out(t`The talk goes in circles. ${name} leaves before you finish.`, { stress: 3 }, { bond: { npc: npc.id, affection: -1, trust: -1 } }), { serious: true }),
        opt('apologize', t('Apologize first'), () => out(t`You apologize. ${name} softens, even if neither of you is sure what for.`, { stress: -1 }, { bond: { npc: npc.id, affection: 3, trust: 2 } })),
        opt('snap', t('Call them out'), () => out(t('You say what you have been holding in. It feels great for about nine seconds.'), { stress: 4, happiness: -2 }, { bond: { npc: npc.id, affection: -6, trust: -4, slight: true, memory: t`You and ${name} had a fight.`, kind: 'argument' } }), { wild: true }),
      ];
    },
  }),

  scene('drift', t('Long time'), ['social'], 'quad', {
    odds: (s) => (peers(s).some((n) => n.away > 5 && n.bond.affection > 10) ? 1.6 : 0),
    cast: (s, rng) => someone(s, rng, (n) => n.away > 5 && n.bond.affection > 10),
    narration: (s) => t`You spot ${npcFirst(sceneNpc(s))} across the quad. It has been weeks since you talked.`,
    choices: (s) => {
      const npc = sceneNpc(s);
      const name = npcFirst(npc);
      return [
        opt('wave', t('Go say hi'), () => out(t`${name} lights up. You catch up on everything you missed.`, { happiness: 3, social: 2 }, { with: npc.id, bond: { npc: npc.id, affection: 4, trust: 2 } })),
        opt('later', t('Text them later'), () => out(t('You send a quick message that evening.'), { social: 1 }, { reply: { npc: npc.id, line: 'hi' } })),
        opt('avoid', t('Pretend not to see them'), () => out(t('You study a tree with great interest until they pass.'), { stress: 1 }, { bond: { npc: npc.id, affection: -3 } })),
      ];
    },
  }),

  scene('trip', t('Road trip'), ['social', 'warm'], 'street', {
    odds: (s) => (peers(s).length >= 2 && s.money > 60 ? (session(s) ? 0.45 : 1.2) : 0),
    cast: (s, rng) => someone(s, rng, (n) => n.bond.affection > 8),
    narration: (s) => t`${npcFirst(sceneNpc(s))} and the others are planning a weekend road trip. There is one seat left.`,
    speaker: (s) => says(sceneNpc(s), t('Gas money is split. Snacks are your responsibility.')),
    choices: (s) => {
      const npc = sceneNpc(s);
      return [
        opt('go', t('Take the seat'), ({ state, rng }) => {
          if (rng.chance(0.25)) return out(t('The car breaks down outside a town with one gas station. You spend the night telling stories. It is somehow perfect.'), { money: -90, happiness: 6, social: 3, energy: -3 }, { with: npc.id, focus: ['explore'], mark: 'road-trip', bond: { npc: npc.id, affection: 6, trust: 4, memory: t('You survived a road trip together.'), kind: 'hangout' } }, { memory: t('A road trip broke down and became a legend.'), tone: 'funny', highlight: true });
          return out(t('Bad playlists, good views, and a diner that serves pie at midnight.'), { money: -60, happiness: 6, social: 3, stress: -4, termScore: inSession(state) ? -0.6 : 0 }, { with: npc.id, focus: ['explore'], mark: 'road-trip', bond: { npc: npc.id, affection: 5, trust: 3, memory: t('You went on a road trip together.'), kind: 'hangout' } });
        }),
        opt('plan', t('Plan a cheaper day trip'), () => out(t('You talk everyone into a lake an hour away. Nobody goes broke.'), { money: -20, happiness: 4, social: 2 }, { with: npc.id, bond: { npc: npc.id, affection: 3, trust: 2 } })),
        opt('stay', t('Sit this one out'), () => out(t('You watch the trip happen through their photos.'), { happiness: -2, social: -1 }, { focus: ['study'], bond: { npc: npc.id, affection: -1 } })),
      ];
    },
  }),

  scene('club', t('Club night'), ['social'], 'quad', {
    variants: 2,
    odds: (s) => (session(s) ? (s.clubs.length ? 0.8 : 0.9) : 0),
    narration: (s) => s.clubs.length
      ? (variant(s) === 1 ? t`${s.clubs[0]} is planning its big event of the semester and needs every pair of hands.` : t`${s.clubs[0]} is meeting tonight, and someone has promised actual food.`)
      : (variant(s) === 1 ? t('A student with a clipboard stops you on the quad and asks if you have ever considered joining a club.') : t('A flyer on every door promises community, leadership, and free snacks. You trust one of those.')),
    choices: (s) => [
      opt('go', s.clubs.length ? t('Show up') : t('Check it out'), ({ rng }) => rng.chance(0.8)
        ? out(t('The people are strange in a way you like. You stay until the end.'), { social: 3, happiness: 3 }, { focus: ['club', 'club'] })
        : out(t('The meeting is forty minutes of arguing about the bylaws.'), { social: 1, stress: 1 }, { focus: ['club'] })),
      opt('lead', t('Volunteer to organize something'), () => out(t('You are now in charge of a spreadsheet and three unreliable people.'), { reputation: 2, network: 1.5, stress: 2, energy: -2 }, { focus: ['club', 'club'] })),
      opt('skip', t('Skip it'), () => out(t('You spend the evening on your own thing.'), { energy: 1 }, { focus: ['hobby'] })),
    ],
  }),

  // ---- Money and work --------------------------------------------------------------------
  scene('broke', t('Almost empty'), ['money'], 'store', {
    odds: (s) => (s.money < 150 ? 3.5 : 0),
    narration: (s) => t`Your bank app shows ${dollars(s.money)}. The app suggests you “review your spending habits.”`,
    choices: (s) => {
      const list = [
        opt('budget', t('Live on rice and spite'), () => out(t('You cook the same pot of rice four ways. Two of them are good.'), { money: 35, happiness: -1, stress: 1 })),
        opt('sell', t('Sell something you own'), ({ rng }) => {
          const cash = rng.int(40, 120);
          return out(t`A stranger buys your old stuff for ${dollars(cash)} and haggles the entire time.`, { money: cash, happiness: -1 });
        }),
        opt('home', t('Call home'), () => out(t('You call home and try to sound like everything is fine.'), { stress: -1 }, { focus: ['call-home'] })),
      ];
      if (s.job) list.unshift(opt('shift', t('Pick up extra shifts'), () => out(t('You take every open shift. Your feet file a complaint.'), { energy: -3, stress: 2, termScore: inSession(s) ? -0.8 : 0 }, { focus: ['shift', 'shift'] })));
      else list.unshift(opt('hunt', t('Apply for a job'), () => out(t('You send your résumé to anyone with a hiring sign.'), { stress: 1 }, { focus: ['job-hunt', 'job-hunt'] })));
      return list.slice(0, 4);
    },
  }),

  scene('job', t('Now hiring'), ['work', 'money'], (s) => (['cafe', 'store', 'dining', 'office'] as const)[variant(s)] ?? 'cafe', {
    variants: 4,
    odds: (s) => (!s.job && s.money < 900 && !s.daily?.chains?.active.some((r) => r.chain === 'hiring') ? (s.money < 250 ? 2.5 : 1.1) : 0),
    narration: (s) => [
      t('A “now hiring” sign is taped to the window. The manager looks desperate in a way you recognize.'),
      t('The campus store is short-staffed, and the line is long enough to prove it.'),
      t('The dining hall is recruiting with a poster that promises free meals and “a fast-paced environment.”'),
      t('A posting on the student job board has your exact availability. That almost never happens.'),
    ][variant(s)]!,
    choices: (s) => {
      const fallback = [JOBS.campus!, JOBS.retail!, JOBS.dining!, s.character.majorId === 'cs' ? JOBS.it! : JOBS.campus!][variant(s)] ?? JOBS.campus!;
      const job = s.time.year >= 2 && (s.gpa ?? 0) >= 3.2 && variant(s) !== 2 ? JOBS.tutor! : s.character.hasCar && variant(s) === 0 ? JOBS.delivery! : fallback;
      return [
        opt('apply', t`Apply: ${job.title}`, ({ state, rng }) => canStart(state, 'hiring') && rng.chance(0.6)
          ? out(t('You fill out the application. The manager says they will call you in for an interview.'), { stress: 1 }, { chain: hiring.go('interview', { job: job.id }, 0) })
          : rng.chance(0.55 + state.stats.reputation / 300)
          ? out(t`You get the job. ${dollars(job.weekly)} a week, and a schedule that now owns part of your life.`, { stress: 2 }, {}, { job: { ...job }, memory: t`You started working as ${job.title}.`, tone: 'serious' })
          : out(t('They say they will call. They have said that to many people.'), { stress: 1 })),
        opt('gig', t('Do a one-off gig instead'), ({ rng }) => {
          const cash = rng.int(50, 110);
          return out(t`You spend a Saturday moving boxes for ${dollars(cash)}.`, { money: cash, energy: -4 });
        }),
        opt('pass', t('Keep your time free'), () => out(t('You walk on. Your evenings remain yours, and your wallet remains thin.'), { stress: -1 }, { focus: ['study'] })),
      ];
    },
  }),

  scene('shift', t('Cover a shift?'), ['work'], 'store', {
    variants: 3,
    odds: (s) => (s.job ? 1.4 : 0),
    narration: (s) => [
      t('Your manager texts. Someone called out, and they need you tonight.'),
      t('A coworker begs you to swap shifts. They look like they have not slept since orientation.'),
      t('A rush is expected at work tonight, and your manager is offering extra hours to anyone who shows up.'),
    ][variant(s)]!,
    choices: (s) => [
      opt('cover', t('Cover the shift'), ({ state, rng }) => {
        const tired = (state.daily?.overwork ?? 0) >= 2;
        if (tired && rng.chance(0.6)) return out(t('You cover it, and fall asleep in the library the next day. The work is eating the semester.'), { energy: -4, stress: 4, termScore: inSession(state) ? -1.8 : 0 }, { focus: ['shift'] });
        return out(t('You cover the shift. The extra pay is real, and so is the headache.'), { energy: -2, stress: 1, termScore: inSession(state) ? -0.5 : 0 }, { focus: ['shift'] });
      }),
      opt('no', t('Say no'), () => out(t('You decline. Your manager sighs in a way that can be heard through text.'), { stress: -1 }, { focus: ['rest'] })),
      ...(s.stats.stress > 65 || s.termScore < 60
        ? [opt('quit', t('Quit the job'), () => out(t('You hand in your notice. Your evenings come back. Your income does not.'), { stress: -6, energy: 3 }, { quit: true }, { memory: t('You quit a job that was eating your semester.'), tone: 'serious' }), { serious: true })]
        : []),
    ],
  }),

  scene('spend', t('A small temptation'), ['money'], 'street', {
    variants: 2,
    odds: (s) => (s.money > 200 ? 0.7 : 0),
    narration: (s) => variant(s) === 0
      ? t('Concert tickets just dropped. Everyone you know is going.')
      : t('Your laptop charger is held together with tape and optimism.'),
    choices: (s) => variant(s) === 0
      ? [
        opt('buy', t('Buy the ticket'), () => out(t('The concert is loud, sweaty, and worth every cent.'), { money: -70, happiness: 6, social: 2, stress: -3, energy: -2 })),
        opt('resell', t('Wait for a cheaper resale'), ({ rng }) => rng.chance(0.5)
          ? out(t('You find a ticket for half price an hour before the show.'), { money: -35, happiness: 5, social: 1 })
          : out(t('The cheap ticket turns out to be fake. You learn this at the door.'), { money: -35, happiness: -4, stress: 3 })),
        opt('save', t('Save the money'), () => out(t('You stay home and feel financially mature and slightly left out.'), { happiness: -1 })),
      ]
      : [
        opt('buy', t('Buy a new charger'), () => out(t('Your laptop charges like a normal object. Civilization returns.'), { money: -30, stress: -2, termScore: inSession(s) ? 0.4 : 0 })),
        opt('tape', t('Add more tape'), ({ rng }) => rng.chance(0.5)
          ? out(t('The tape holds. Engineering at its finest.'), { happiness: 1 })
          : out(t('The charger dies in the middle of an assignment.'), { money: -30, stress: 4, termScore: inSession(s) ? -0.8 : 0 })),
      ],
  }),

  // ---- Body and mind ---------------------------------------------------------------------
  scene('burnout', t('Running on empty'), ['health'], home, {
    odds: (s) => (s.stats.energy < 35 || s.stats.stress > 70 ? 3.5 : 0),
    narration: (s) => s.stats.stress > 70
      ? t('Your chest is tight and your to-do list has started reproducing. Something has to give.')
      : t('You have read the same sentence five times. Your body is filing for a break.'),
    choices: (s) => [
      opt('rest', t('Take a real day off'), () => out(t('You sleep, eat something green, and do nothing useful. It is glorious.'), { energy: 8, stress: -6, health: 2, happiness: 2 }, { focus: ['rest', 'rest'] })),
      opt('walk', t('Go for a long walk'), () => out(t('The air outside is cold and clarifying.'), { stress: -4, health: 2, happiness: 2 }, { focus: ['exercise'] })),
      opt('push', t('Push through'), ({ state, rng }) => rng.chance(state.stats.health < 50 ? 0.6 : 0.35)
        ? out(t('You push through and crash hard. The next two days are a blur.'), { energy: -4, health: -4, stress: 4 }, { focus: ['study'] })
        : out(t('Somehow you hold it together and finish what you started.'), { termScore: inSession(s) ? 1.2 : 0, energy: -4, stress: 3 }, { focus: ['study', 'study'] })),
    ],
  }),

  scene('sick', t('Coming down with something'), ['health'], home, {
    odds: (s) => (s.stats.health < 60 ? 2.2 : 0.25),
    narration: () => t('Your throat feels like sandpaper. The whole floor has been coughing for a week.'),
    choices: (s) => [
      opt('clinic', t('Go to the health center'), () => out(t('A nurse tells you to rest and drink water. Revolutionary.'), { health: 5, money: -15, stress: -1 }, { focus: ['rest'] })),
      opt('sleep', t('Sleep it off'), ({ rng }) => rng.chance(0.7)
        ? out(t('Two days of sleep and soup do the job.'), { health: 3, energy: 3 }, { focus: ['rest', 'rest'], skip: inSession(s) })
        : out(t('It lingers. You spend the week sniffling into your sleeves.'), { health: -3, energy: -3 }, { focus: ['rest'] })),
      opt('ignore', t('Ignore it'), ({ rng }) => rng.chance(0.55)
        ? out(t('Ignoring it makes it worse. Now you are sick and behind.'), { health: -6, energy: -4, stress: 3 })
        : out(t('By Thursday it is gone. You take full credit.'), { happiness: 1 })),
    ],
  }),

  scene('evening', t('An open evening'), ['warm'], home, {
    variants: 3,
    odds: () => 0.8,
    narration: (s) => {
      if (variant(s) === 0) return t('For once nothing is due tonight. The evening stretches out in front of you, suspicious in its emptiness.');
      if (variant(s) === 1) return t('The sun is setting over campus. You have a few hours that belong to nobody.');
      return marked(s, 'road-trip')
        ? t('A photo from the road trip pops up on your phone. You have a free evening and no plan.')
        : t('Your plans fell through. The night is suddenly yours.');
    },
    choices: (s) => {
      const list = [
        opt('move', t('Work out'), () => out(t('You sweat out the week. Your legs will report this tomorrow.'), { health: 2, stress: -2 }, { focus: ['exercise', 'exercise'] })),
        opt('hobby', t('Do something just for you'), () => out(t('You lose track of time doing something nobody assigned.'), { happiness: 3, stress: -2 }, { focus: ['hobby', 'hobby'] })),
        opt('explore', t('Wander into town'), ({ rng }) => rng.chance(0.3)
          ? out(t('You find a tiny bookstore café and decide it is your new headquarters.'), { happiness: 4, stress: -2 }, { focus: ['explore'] })
          : out(t('You walk until the streetlights come on.'), { happiness: 2, stress: -1 }, { focus: ['explore'] })),
      ];
      list.push(inSession(s)
        ? opt('ahead', t('Get ahead on schoolwork'), ({ state, rng }) => studyOutcome(state, rng, 2))
        : opt('project', t('Work on a side project'), () => out(t('You chip away at a project of your own.'), { skills: 1, happiness: 1 }, { focus: ['project', 'project'] })));
      return list;
    },
  }),

  scene('project', t('An idea'), ['career'], 'library', {
    odds: (s) => (hasTrait(s, 'ambitious') || s.stats.skills > 25 ? 0.9 : 0.35),
    narration: (s) => s.life.projectProgress > 0
      ? t('Your half-finished side project is staring at you from the desktop.')
      : t('You have an idea for a project. It is either brilliant or a waste of a month.'),
    choices: () => [
      opt('build', t('Put in the hours'), () => out(t('You build. It breaks. You fix it. Progress, technically.'), { skills: 1.5, energy: -2 }, { focus: ['project', 'project', 'project'] })),
      opt('share', t('Ask someone for feedback'), ({ rng }) => rng.chance(0.6)
        ? out(t('The feedback is blunt and useful. The project gets better.'), { skills: 1.5, network: 1 }, { focus: ['project'] })
        : out(t('They say “cool” and change the subject.'), { happiness: -1 }, { focus: ['project'] })),
      opt('shelve', t('Shelve it'), () => out(t('The idea goes into the folder with the other ideas.'), { stress: -1 }, { focus: ['rest'] })),
    ],
  }),

  scene('career', t('After graduation'), ['career'], 'career', {
    variants: 3,
    cooldown: 6,
    odds: (s) => (s.flags.earlyOfferEmployer ? 0 : s.time.year >= 3 ? 1.4 : s.time.year === 2 ? 0.4 : 0),
    narration: (s) => {
      if (variant(s) === 1) return t`A job alert for ${majorById(s.character.majorId).roles[0] ?? t('Associate')} arrives while you are eating cereal.`;
      if (variant(s) === 2) return t('Your résumé is open in one tab and a dozen job postings are open in the others.');
      return s.time.year >= 4
        ? t('Graduation is close enough to see. Your inbox is full of job alerts and none of them are offers.')
        : t('Everyone around you seems to have an internship lined up. You have a vague sense of dread.');
    },
    choices: () => [
      opt('apply', t('Send applications'), ({ state, rng }) => rng.chance(0.25 + state.stats.skills / 250)
        ? out(t('One application gets a reply. A real person wants to talk to you.'), { happiness: 4, network: 1 }, { focus: ['career', 'career'] }, { interviews: 1 })
        : out(t('You send applications into the void. The void sends an automated receipt.'), { stress: 2 }, { focus: ['career', 'career'] }, { ghosts: 1 })),
      opt('network', t('Message an alum'), ({ state, rng }) => rng.chance(0.4 + state.stats.network / 200)
        ? out(t('An alum answers and offers twenty minutes of honest advice.'), { network: 3, skills: 0.5 }, { focus: ['career'] })
        : out(t('Your message is seen and never answered.'), { happiness: -1 }, { focus: ['career'] })),
      opt('later', t('Worry about it later'), () => out(t('Future you can handle it. Future you is going to be furious.'), { stress: -2 }, { focus: ['hobby'] })),
    ],
  }),

  scene('family', t('A call from home'), ['warm'], home, {
    variants: 3,
    odds: (s) => (session(s) ? 0.5 : 1.5),
    narration: (s) => [
      t('Home is calling. You know the first question will be about your grades and the second about whether you are eating.'),
      t('Your family has sent three photos of the dog and is now calling to discuss them.'),
      t('A call from home comes in at the exact moment you sit down to relax.'),
    ][variant(s)]!,
    choices: () => [
      opt('answer', t('Pick up'), () => out(t('You talk for forty minutes. It is nosy and warm in equal parts.'), { happiness: 2, stress: -2 }, { focus: ['call-home'] })),
      opt('honest', t('Tell them how it’s really going'), ({ state, rng }) => rng.chance(0.65)
        ? out(t('They listen without lecturing. You did not expect that.'), { stress: -5, happiness: 3 }, { focus: ['call-home'] })
        : out(t('It turns into a lecture about responsibility.'), { stress: state.stats.stress > 60 ? 4 : 2 }, { focus: ['call-home'] }), { serious: true }),
      opt('later', t('Let it ring'), () => out(t('You text back “in class.” You are not in class.'), { stress: 1 })),
    ],
  }),

  scene('break', t('Time off'), ['warm'], 'street', {
    variants: 2,
    odds: (s) => (session(s) ? 0 : 3),
    narration: (s) => s.time.term === 'summer'
      ? (variant(s) === 0 ? t('Summer stretches ahead. The days are long and nobody is grading them.') : t('It is hot, slow, and the group chat is half asleep.'))
      : t('Winter break. Campus is empty, and the quiet feels borrowed.'),
    choices: (s) => [
      opt('earn', t('Make some money'), ({ state }) => state.job
        ? out(t('You work through the break. The paycheck is the souvenir.'), { energy: -2 }, { focus: ['shift', 'shift'] })
        : out(t('You pick up odd jobs around town.'), { money: 120, energy: -3 })),
      opt('learn', t('Learn something new'), () => out(t('You teach yourself something no class required.'), { skills: 2, happiness: 1 }, { focus: ['project', 'study'] })),
      opt('rest', t('Do absolutely nothing'), () => out(t('You rest like it is a competitive sport.'), { energy: 6, stress: -5, health: 2 }, { focus: ['rest', 'rest'] })),
      ...(s.time.year >= 2 ? [opt('prep', t('Prepare for next year'), () => out(t('You update your résumé and make a plan you might even follow.'), { network: 1, skills: 1 }, { focus: ['career', 'career'] }))] : []),
    ],
  }),

  careerFair,
  ...chainEvents(),
];

export const DAILY_BY_ID = new Map(DAILY_EVENTS.map((event) => [event.id, event]));

export function isDailyEvent(id: string): boolean {
  return DAILY_BY_ID.has(id);
}
