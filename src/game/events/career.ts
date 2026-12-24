import { backgroundById } from '../backgrounds';
import { formulaPct, internshipNegotiationChance, jobOfferNegotiationChance } from '../formulas';
import { friendActive, friendUnavailable } from '../friendship';
import { majorById } from '../majors';
import { hasTrait } from '../traits';
import { ev, say, who } from './helpers';
import type { GameEvent, Outcome } from './types';

import { t } from '../../i18n/text';
const ORGS = [
  t('Northline Systems'),
  t('Brass & Harbor'),
  t('Fieldnote Analytics'),
  t('Little Lantern Studio'),
  t('Kindred Health'),
  t('Vellum & Co.'),
  t('Brightparcel'),
  t('Second Shift Labs'),
  t('Halcyon Foods'),
  t('Paperroute Media'),
  t('Municipal Credit Union'),
  t('Helioform'),
];

export const careerEvents: GameEvent[] = [
  ev({
    id: 'career-fair',
    title: t('The career fair'),
    weight: 5,
    categories: ['career'],
    focuses: ['life', 'midterm'],
    years: [2, 3, 4],
    terms: ['fall', 'spring'],
    location: 'career',
    narration: (s) => {
      const major = majorById(s.character.majorId);
      return t`The gym has been converted into hope with tablecloths. A banner says MEET YOUR FUTURE. Recruiters smile in identical lanyards.\n\nYou say "${major.name}" and watch the smile become a QR code. "Apply online," they say, warmly, as if the sentence were a gift.`;
    },
    choices: () => [
      say('circuit', t('Do the whole circuit'), t('You collect pens, mints, and twelve instructions to apply online. One person actually looks at your resume. They nod like a door that is not locked, exactly, but is not open.'), {
        effects: { network: 4, stress: 3, energy: -5, reputation: 1 },
        applications: 8,
        ties: 1,
        memory: t('The career fair told you to apply online.'),
        tone: 'funny',
        highlight: true,
      }),
      say('one', t('Talk to one person like a human'), t('You skip the pitch. You ask what they actually do on Tuesdays. The recruiter looks relieved and tells you. You leave with a name, not a destiny.'), {
        effects: { network: 6, stress: -1, skills: 1 },
        ties: 1,
        memory: t('One recruiter talked to you like a person.'),
        tone: 'warm',
        highlight: true,
      }),
      say('leave', t('Leave and work on a project'), t('The gym is a mirage. A finished project is a fact. You spend the hour making something you can point at.'), {
        effects: { skills: 4, stress: 1, termScore: 1 },
        projects: 1,
        tone: 'serious',
      }),
    ],
  }),
  ev({
    id: 'career-center',
    title: t('The career center'),
    weight: 3,
    once: true,
    categories: ['career'],
    focuses: ['life'],
    years: [3, 4],
    location: 'office',
    narration: () =>
      t`The career center has a bowl of candy and a portal. Your appointment begins twelve minutes late and ends with a handout titled Elevating Your Narrative.\n\nThe counselor is kind. The handout was written in 2014 and is not ashamed.`,
    choices: () => [
      say('listen', t('Take the useful third of the advice'), t('Buried in the synergy there is a true thing: your resume is a list of duties, not decisions. You rewrite three bullets. They start to sound like you did something.'), {
        effects: { skills: 3, stress: -2, reputation: 2 },
        memory: t('The career center was mostly a PDF. Three bullets were real.'),
        tone: 'warm',
      }),
      say('mock', t('Book a mock interview'), t('A stranger asks you to tell them about yourself. You hear the answer fail in real time, which is a gift you did not want and needed.'), {
        effects: { skills: 4, stress: 4, network: 1 },
        interviews: 1,
        memory: t('A mock interview showed you the flinch.'),
        tone: 'serious',
      }),
      say('portal', t('Smile and return to the portal'), t('You leave with a mint and the same twelve tabs. The candy is good. The future is not in the candy.'), {
        effects: { stress: 2, happiness: -1 },
        tone: 'funny',
      }),
    ],
  }),
  ev({
    id: 'entry-level',
    title: t('Entry level'),
    weight: 4,
    categories: ['career'],
    focuses: ['life', 'midterm'],
    years: [3, 4],
    location: 'library',
    narration: (s) => {
      const major = majorById(s.character.majorId);
      const role = major.roles[0] ?? t('Associate');
      return t`The posting is titled ${role} I. It is entry level. It requires three years of experience, a portfolio, and "a passion for excellence."\n\nThe wage is polite. The adjectives are not.`;
    },
    choices: (s) => [
      say('apply', t('Apply anyway'), t('You apply as the person you are, not the person in the ad. The portal accepts the file. Acceptance, here, means the file did not bounce.'), {
        effects: { stress: 3, energy: -3 },
        applications: 4,
        memory: t('You applied to an entry-level job that wanted a veteran.'),
        tone: 'funny',
        highlight: true,
      }),
      {
        id: 'pad',
        label: t('Pad the resume'),
        wild: true,
        detail: t('Someone may notice.'),
        resolve: ({ rng }) => {
          if (rng.chance(0.22)) {
            return {
              text: t('A human reads it. A human notices. The rejection is specific, which is almost an honor. Your reputation in one small inbox is "do not."'),
              effects: { reputation: -6, stress: 6, happiness: -3 },
              applications: 1,
              memory: t('A padded resume got caught.'),
              tone: 'brutal',
              highlight: true,
            };
          }
          if (rng.chance(0.35)) {
            return {
              text: t('The padding buys a screen. You are not ready for the screen. You learn this live, in a video box, while your own face watches you.'),
              effects: { stress: 5, skills: 1, reputation: -1 },
              applications: 1,
              interviews: 1,
              memory: t('An inflated resume got you an interview you felt in your teeth.'),
              tone: 'serious',
            };
          }
          return {
            text: t('The portal swallows the prettier version of you and says nothing. The silence is the same silence honest people receive. You have spent a piece of integrity on a null result.'),
            effects: { stress: 3, happiness: -2 },
            applications: 1,
            ghosts: 1,
            memory: t('You padded a resume and the void did not care.'),
            tone: 'serious',
          };
        },
      },
      say('project', t('Build the thing they want instead'), t`You spend the week on a small, real ${s.character.majorId === 'art' ? 'piece' : 'project'}. It will not satisfy the posting. It will satisfy a better conversation later.`, {
        effects: { skills: 5, energy: -6, stress: 2 },
        projects: 1,
        memory: t('You answered a ridiculous posting by making something.'),
        tone: 'warm',
      }),
      say('skip', t('Close the tab'), t('You refuse the theater. The tab dies. The rent does not. Still, you keep an hour of your life.'), {
        effects: { stress: -2, happiness: 1 },
        tone: 'warm',
      }),
    ],
  }),
  ev({
    id: 'ai-market',
    title: t('The junior seat'),
    weight: 4,
    categories: ['career'],
    focuses: ['life'],
    years: [3, 4],
    location: 'cafe',
    narration: (s) => {
      const major = s.character.majorId;
      const line =
        major === 'cs' || major === 'engineering'
          ? t('A posting for junior developers has been rewritten overnight. The new sentence is "AI-assisted." The old sentence, the job, is gone.')
          : major === 'art' || major === 'communications'
            ? t('A studio wants a junior who can "direct the tools." The tools are doing the part you went into debt to learn. The directing pays like an internship that lost its nerve.')
            : t('An entry role you have been watching vanishes into "the team is leveraging automation." The email wishes you a vibrant search.');
      return t`${line}\n\nEveryone at the next table is discussing it in the tone of people who would like to be early rather than replaced.`;
    },
    choices: () => [
      say('learn', t('Learn the tool without worshipping it'), t('You spend a week seeing what it can do and where it invents. The skill is real. The panic is not a plan. You keep both in view.'), {
        effects: { skills: 5, stress: 3, energy: -4 },
        memory: t('You learned the new tools without handing them your whole job.'),
        tone: 'serious',
        highlight: true,
      }),
      say('spray', t('Apply to forty more jobs'), t('You become a person who applies. The applications leave. A few automated replies thank you for your vibrant interest. Your soul files a complaint.'), {
        effects: { stress: 7, happiness: -4, energy: -6 },
        applications: 40,
        ghosts: 12,
        memory: t('You applied to forty jobs and the void applied back.'),
        tone: 'brutal',
        highlight: true,
      }),
      say('mentor', t('Ask your professor what they are seeing'), t('They do not pretend the market is a moral test. They tell you which skills are still human and which line on your resume is decoration. You leave angrier and clearer.'), {
        effects: { stress: -2, skills: 2, network: 2 },
        gradIntent: 1,
        rel: [{ who: 'mentor', affection: 4, trust: 4, memory: t('You asked them about the market honestly.') }],
        tone: 'warm',
      }),
    ],
  }),
  ev({
    id: 'leetcode',
    title: t('The puzzle that ate the month'),
    weight: 3,
    categories: ['career', 'academic'],
    focuses: ['life', 'midterm'],
    years: [2, 3, 4],
    when: (s) => s.character.majorId === 'cs' || s.character.majorId === 'engineering',
    location: 'library',
    weather: 'night',
    narration: (s) => {
      const friend = who(s, 'friend');
      const speaker = friendActive(s) ? friend.name : t('A classmate');
      return t`${speaker} says the puzzles are "kind of relaxing." On the screen, a problem asks you to invent a tree as if that were a personality.\n\nSomewhere a company believes this is the same skill as doing the job.`;
    },
    choices: () => [
      say('practice', t('Practice, with a timer and a limit'), t('You do an hour, then stop, like a person with a life. A few patterns stick. You do not become the sort of monk the forums recommend.'), {
        effects: { skills: 4, stress: 3, energy: -4, termScore: -1 },
        memory: t('You practiced interviews without letting them eat the month.'),
        tone: 'serious',
      }),
      say('obsess', t('Let it become the personality'), t('You grind until your dreams have indices. You get faster. You also forget a friend\'s birthday, which does not appear in the solution.'), {
        effects: { skills: 8, stress: 8, happiness: -5, social: -4, energy: -8 },
        rel: [{ who: 'friend', affection: -4, memory: t('The puzzles ate your attention.') }],
        memory: t('Interview prep swallowed a month.'),
        tone: 'brutal',
        highlight: true,
      }),
      say('refuse', t('Refuse the puzzle cult'), t('You put the time into a project a human can use. If a company needs you to invert a binary tree on a whiteboard, they may not be your company. This is either wisdom or cope. You choose it anyway.'), {
        effects: { skills: 3, happiness: 2, stress: -2 },
        projects: 1,
        tone: 'warm',
        memory: t('You skipped the puzzle grind and built something instead.'),
      }),
    ],
  }),
  ev({
    id: 'ghosted',
    title: t('We were impressed by the volume'),
    weight: 4,
    categories: ['career'],
    focuses: ['life', 'summer'],
    years: [3, 4],
    when: (s) => s.applications >= 4 || s.time.year === 4,
    location: 'dorm',
    narration: () =>
      t`The email arrives at 6:12 a.m., which is a cruel hour for a form letter.\n\n"We were impressed by the volume of talented applicants." They do not say your name in the sentence that matters. The role has been filled, or vanished, or was never a role so much as a net.`,
    choices: () => [
      say('log', t('Log it and keep going'), t('You add a tick to a private count. The count is not your worth. It is data. You send two more applications before breakfast and then you eat.'), {
        effects: { stress: 3, happiness: -2 },
        applications: 2,
        ghosts: 1,
        memory: t('A rejection praised the volume of applicants.'),
        tone: 'serious',
      }),
      say('break', t('Take the day off the portal'), t('You close the laptop and walk until your thoughts change temperature. The email will be there tomorrow. So, unfortunately, will you.'), {
        effects: { stress: -4, happiness: 2, energy: 4 },
        ghosts: 1,
        tone: 'warm',
        memory: t('You let a rejection sit for a day.'),
      }),
      say('mentor-note', t('Forward it to your mentor'), t('They reply with one line: "This is the market, not a verdict." It does not get you a job. It gets you through a Tuesday.'), {
        effects: { stress: -3, happiness: 3 },
        ghosts: 1,
        rel: [{ who: 'mentor', affection: 3, trust: 3, memory: t('You showed them the rejection.') }],
        tone: 'warm',
        highlight: true,
      }),
    ],
  }),
  ev({
    id: 'unpaid',
    title: t('Great exposure'),
    weight: 4,
    categories: ['career', 'money'],
    focuses: ['summer', 'life'],
    years: [2, 3],
    location: 'office',
    narration: (s) => {
      const org = t('Little Lantern Studio');
      const bg = backgroundById(s.character.backgroundId);
      return t`${org} would love to have you. The role is unpaid, remote-in-theory, and rich in exposure. Exposure, you notice, does not swipe at a register.\n\n${bg.id === 'wealthy' || bg.id === 'upper-middle' ? t('Your family could cover the summer. That is a fact, not a personality.') : t('Taking it means the dining-hall job goes, and the dining-hall job is how you eat.')}`;
    },
    choices: (s) => {
      const bg = backgroundById(s.character.backgroundId);
      const painful = bg.unpaidEase < 0.5;
      return [
        say('take', t('Take the unpaid role'), painful
          ? t('You take it. The work is real and the fridge gets theoretical. You learn the job and the particular anger of being useful for free. By August you have a line on a resume and a new respect for your own limits.')
          : t('You take it. The work is real. Someone at home makes the summer possible, and you try not to narrate that as grit. You leave with a skill and a debt to the truth.'), {
          effects: { skills: 10, network: 6, stress: painful ? 10 : 4, happiness: painful ? -4 : 1, money: painful ? -500 : -120, reputation: 3 },
          internship: { title: t('Unpaid associate'), org: t('Little Lantern Studio'), paid: false },
          flags: { tookUnpaid: true },
          memory: t('You took an unpaid summer and called it what it was.'),
          tone: 'serious',
          highlight: true,
        }),
        say('refuse', t('Keep the paid work'), t('You decline with a polite sentence and an impolite feeling. The paid hours are less glamorous and more edible. Your skills grow slower. Your account does not panic.'), {
          effects: { money: 900, skills: 3, stress: -2 },
          memory: t('You turned down unpaid exposure and kept the paycheck.'),
          tone: 'warm',
          highlight: true,
        }),
        say('negotiate', t('Ask for a stipend'), t('You ask. There is a pause, then a bus voucher and the word "unfortunately." You have your answer. You also have the rare feeling of having named a price.'), {
          effects: { reputation: 2, stress: 2, money: 40, skills: 1 },
          memory: t('You asked an unpaid internship to pay you. They offered a voucher.'),
          tone: 'funny',
          highlight: true,
        }),
      ];
    },
  }),
  ev({
    id: 'grad-talk',
    title: t('Have you thought about graduate school'),
    weight: 6,
    once: true,
    categories: ['career', 'academic'],
    focuses: ['life', 'midterm'],
    years: [2, 3, 4],
    location: 'office',
    narration: (s) => {
      const m = who(s, 'mentor');
      const last = m.person.name.split(' ').slice(-1)[0];
      const major = majorById(s.character.majorId);
      return t`Prof. ${last} asks it casually, which is how serious questions dress. Graduate school. A ${major.programs[0]?.degree ?? "master's"} in ${major.programs[0]?.name ?? major.name}.\n\nIt is not an escape from the market. It is a different bill, a different room, and more years of becoming.`;
    },
    choices: () => [
      say('yes', t('Say you have been thinking about it'), t('You have, even if the thought was only a shape. The professor tells you what a real application needs: grades, a person who will write honestly, and a question you can stand.'), {
        effects: { stress: 2, skills: 1 },
        gradIntent: 2,
        recommendations: 1,
        rel: [{ who: 'mentor', affection: 5, trust: 6, memory: t('You talked about graduate school seriously.') }],
        memory: t('A professor asked about graduate school and you did not dodge.'),
        tone: 'serious',
        highlight: true,
      }),
      say('research', t('Ask to try the work first'), t('They put you on a small piece of the real work. It is slower than a fantasy and more interesting. You find out whether you like the life or only the title.'), {
        effects: { skills: 4, stress: 3, energy: -4, termScore: 1 },
        research: true,
        gradIntent: 1,
        recommendations: 1,
        memory: t('You tried research before you tried an application.'),
        tone: 'warm',
        highlight: true,
      }),
      say('no', t('Say you want a job, plainly'), t('They do not flinch. Not every mind needs another degree to be a mind. They offer to look at your resume instead. The offer is ordinary and huge.'), {
        effects: { stress: -2, network: 2 },
        rel: [{ who: 'mentor', trust: 4, memory: t('You said you wanted work, not more school.') }],
        memory: t('You told a professor you were aiming at a job.'),
        tone: 'warm',
      }),
    ],
  }),
  ev({
    id: 'recommendation',
    title: t('Would you write for me'),
    weight: 3,
    once: true,
    categories: ['career'],
    focuses: ['life'],
    years: [3, 4],
    when: (s) => s.gradIntent > 0 || s.applications > 0 || s.time.year === 4,
    location: 'office',
    narration: (s) => {
      const m = who(s, 'mentor');
      const last = m.person.name.split(' ').slice(-1)[0];
      return t`You ask Prof. ${last} for a letter. The pause is the length of their memory of you.\n\nLetters are not favors exactly. They are a person putting their name next to yours in a room you cannot enter.`;
    },
    choices: (s) => {
      const known = s.cast.mentor.affection >= 8 || s.research;
      return [
        say('ask', t('Ask directly'), known
          ? t('They say yes, and they mean a real letter, not a template with your name poured in. You leave the office lighter by one future.')
          : t('They say they can write that you attended. You hear the difference. It is fair. It is also a small cold front.'), {
          effects: { stress: known ? -4 : 3, happiness: known ? 4 : -1 },
          recommendations: known ? 1 : 0,
          rel: [{ who: 'mentor', affection: known ? 4 : -1, trust: known ? 4 : 1, memory: known ? t('They agreed to write a real letter.') : t('They could only write a thin letter.') }],
          memory: known ? t('A professor agreed to recommend you.') : t('You asked for a letter before you had given them a reason.'),
          tone: known ? 'warm' : 'serious',
          highlight: true,
        }),
        say('earn', t('Ask what they would need to say yes'), t('They tell you. It is specific: come to the work, or come to office hours, or stop disappearing. You do one of those things. The letter gets truer.'), {
          effects: { stress: 2, skills: 2, termScore: 2 },
          recommendations: 1,
          research: s.research || s.character.majorId === 'biology' || s.character.majorId === 'psychology',
          rel: [{ who: 'mentor', affection: 6, trust: 6, memory: t('You asked how to earn the letter.') }],
          memory: t('You earned a recommendation instead of requesting a miracle.'),
          tone: 'warm',
          highlight: true,
        }),
      ];
    },
  }),
  ev({
    id: 'senior-grind',
    title: t('How many doors'),
    weight: 8,
    once: true,
    categories: ['career'],
    focuses: ['life', 'midterm'],
    years: [4],
    terms: ['fall', 'spring'],
    location: 'library',
    weather: 'night',
    narration: (s) => {
      const major = majorById(s.character.majorId);
      return t`Senior year. The portal is a second campus. ${major.name} is on the resume in a font that is trying to be calm.\n\nYou can send a careful few, a tiring many, or a blizzard. The market may not read them in that order.`;
    },
    choices: () => [
      say('few', t('A careful twelve'), t('You write like a person. Twelve applications, each with a sentence that could only be yours. It is slower. It is also readable.'), {
        effects: { stress: 4, energy: -5, skills: 2 },
        applications: 12,
        interviews: 1,
        memory: t('You sent twelve careful applications.'),
        tone: 'warm',
        highlight: true,
      }),
      say('many', t('Forty, and then touch grass'), t('You build a system and then obey it. Forty go out. Your eyes dry. A friend drags you outside before you become a cover letter.'), {
        effects: { stress: 7, energy: -8, happiness: -2, social: 1 },
        applications: 40,
        ghosts: 8,
        interviews: 1,
        rel: [{ who: 'friend', affection: 3, memory: t('They pulled you out of the portal.') }],
        memory: t('You applied to forty jobs in senior year.'),
        tone: 'serious',
        highlight: true,
      }),
      say('blizzard', t('One hundred. Become the blizzard.'), t('You apply until the word "excited" leaves your body. The last thirty are copies of a person you do not quite respect. Statistically, maybe one is read.'), {
        effects: { stress: 12, happiness: -8, energy: -12, health: -4 },
        applications: 100,
        ghosts: 30,
        memory: t('You applied to a hundred jobs and felt each one less.'),
        tone: 'brutal',
        highlight: true,
      }),
      say('people', t('Stop applying and ask humans'), t('You write three actual people: a mentor, a boss, a friend of a shift. One of them answers with a name. The portal remains hungry. You feed it less.'), {
        effects: { network: 8, stress: 2, skills: 1 },
        applications: 5,
        interviews: 1,
        ties: 1,
        memory: t('You asked people instead of only asking a portal.'),
        tone: 'warm',
        highlight: true,
      }),
    ],
  }),
  ev({
    id: 'almost-offer',
    title: t('We are pleased'),
    weight: 3,
    once: true,
    categories: ['career'],
    focuses: ['life', 'midterm', 'finals'],
    years: [4],
    when: (s) => s.applications >= 8 || s.internships.length > 0 || s.stats.network > 30,
    location: 'quad',
    narration: () =>
      t`The subject line is "Next steps." Your hands do a small undignified thing. The first paragraph is warm. The second paragraph is a scheduling link. The third, sent four hours later, says the role has been "repaused."\n\nYou learn a new verb for no.`,
    choices: () => [
      {
        id: 'wait',
        label: t('Reply with dignity and wait'),
        resolve: ({ rng }) => {
          if (rng.chance(0.45)) {
            return {
              text: t('They unpause. It is not an apology so much as a calendar. You have an interview. You prepare like a person who has already been ghosted once and intends to be ready anyway.'),
              effects: { stress: 4, happiness: 4, skills: 1 },
              interviews: 1,
              offers: 0,
              memory: t('An offer-shaped email vanished, then became an interview.'),
              tone: 'serious',
              highlight: true,
            };
          }
          return {
            text: t('The repause is permanent. You reply once, kindly, and then you stop performing patience for a company that lost its own thread. The sting is real. It is also information.'),
            effects: { stress: 6, happiness: -5 },
            ghosts: 1,
            flags: { rescinded: true },
            memory: t('A near-offer was repaused into nothing.'),
            tone: 'brutal',
            highlight: true,
          };
        },
      },
      say('vent', t('Tell your friend before you reply'), t('They let you be furious in complete sentences. Then you send the calm email. The order matters.'), {
        effects: { stress: -2, happiness: -1, social: 2 },
        ghosts: 1,
        flags: { rescinded: true },
        rel: [{ who: 'friend', affection: 4, memory: t('They heard the almost-offer die.') }],
        memory: t('You almost had an offer. Then the company repaused itself.'),
        tone: 'serious',
        highlight: true,
      }, { disabled: friendUnavailable }),
    ],
  }),
  // Final project.
  ev({
    id: 'internship-offer',
    title: t('Internship Opportunity'),
    weight: 5,
    once: true,
    categories: ['career', 'work'],
    focuses: ['life'],
    years: [2, 3],
    terms: ['spring'],
    requires: [
      { path: 'gpa', op: '>=', value: 2.8 },
      { anyOf: [
        { path: 'projects', op: '>=', value: 1 },
        { path: 'stats.network', op: '>=', value: 25 },
      ] },
    ],
    image: '/art/events/internship-offer.webp',
    location: 'career',
    narration: (s) => {
      const org = offerOrg(s, 0);
      const why = s.projects >= 1 ? t('They saw a project you built') : t('Someone in your network passed your name along');
      return t`${org} emails about a part-time spring internship: twelve hours a week, paid, with a real supervisor. ${why}, and they would like an answer by Monday.\n\nIt would sit on top of your classes, not instead of them.`;
    },
    choices: (s) => {
      const org = offerOrg(s, 0);
      const major = majorById(s.character.majorId);
      const title = `${major.roles[0] ?? t('Associate')} intern`;
      const chance = internshipNegotiationChance(s);
      return [
        say('accept', t('Accept the offer'), t`You say yes. The work is real and so is the paycheck. Your evenings get shorter, and your resume gets a line you can talk about for ten minutes.`, {
          effects: { money: 1200, skills: 8, termScore: -4, energy: -8 },
          internship: { title, org, paid: true },
          memory: t`You took a paid internship at ${org}.`,
          tone: 'warm',
          highlight: true,
        }, { detail: t('$1,200 for the term; classes will feel it.') }),
        {
          id: 'negotiate',
          label: t('Negotiate the hours and pay'),
          detail: t`About a ${formulaPct(chance)} chance.${hasTrait(s, 'ambitious') ? t(' Ambitious: you know what to ask for.') : ''}`,
          resolve: ({ state, rng }): Outcome => {
            if (rng.chance(internshipNegotiationChance(state))) {
              return {
                text: t`${org} agrees to fewer hours and a higher rate. You start the job on better terms than you were offered.`,
                effects: { money: 1600, skills: 8, termScore: -2, energy: -6 },
                internship: { title, org, paid: true },
                memory: t`You negotiated a better internship at ${org}.`,
                tone: 'warm' as const,
                highlight: true,
              };
            }
            return {
              text: t`${org} replies that they have "decided to move forward with other candidates." The negotiation is over, and so is the offer.`,
              effects: { stress: 4, happiness: -3 },
              memory: t('An internship offer disappeared when you negotiated.'),
              tone: 'brutal' as const,
              highlight: true,
            };
          },
        },
        say('decline', t('Decline and protect your semester'), t('You thank them and say no. The semester stays manageable. You keep their email in case they ask again.'), {
          effects: { stress: -2 },
          tone: 'serious',
        }),
      ];
    },
  }),
  // Final project.
  ev({
    id: 'graduation-job-offer',
    title: t('Graduation Job Offer'),
    weight: 8,
    once: true,
    categories: ['career'],
    focuses: ['life', 'midterm'],
    years: [4],
    terms: ['spring'],
    requires: [
      { path: 'applications', op: '>=', value: 12 },
      { path: 'interviews', op: '>=', value: 1 },
      { path: 'gpa', op: '>=', value: 2.0 },
      { path: 'flags.rescinded', op: '!=', value: true },
    ],
    image: '/art/events/graduation-job-offer.webp',
    location: 'graduation',
    weather: 'golden',
    narration: (s) => {
      const org = offerOrg(s, 1);
      const role = offerRole(s);
      return t`After ${s.applications} applications and ${s.interviews} ${s.interviews === 1 ? 'interview' : 'interviews'}, ${org} sends a written offer: ${role}, starting after graduation.\n\nThe offer depends on you actually graduating. They would like a signature within the week.`;
    },
    choices: (s) => {
      const org = offerOrg(s, 1);
      const role = offerRole(s);
      const chance = jobOfferNegotiationChance(s);
      return [
        say('accept', t('Accept the offer'), t`You sign. For the first time in four years, the future has a start date. Now you just have to finish the semester.`, {
          effects: { stress: -8, happiness: 6 },
          flags: { earlyOfferEmployer: org, earlyOfferRole: role },
          memory: t`You accepted an offer from ${org} before graduation.`,
          tone: 'warm',
          highlight: true,
        }),
        {
          id: 'negotiate',
          label: t('Negotiate before signing'),
          detail: t`About a ${formulaPct(chance)} chance.${hasTrait(s, 'ambitious') ? t(' Ambitious: you came prepared.') : ''}`,
          resolve: ({ state, rng }): Outcome => {
            if (rng.chance(jobOfferNegotiationChance(state))) {
              return {
                text: t`You ask for a better salary and a firm start date. ${org} says yes to both. The offer is stronger, and so is your confidence.`,
                effects: { stress: -8, happiness: 8 },
                flags: { earlyOfferEmployer: org, earlyOfferRole: role, earlyOfferNegotiated: true },
                memory: t`You negotiated a stronger offer from ${org}.`,
                tone: 'warm' as const,
                highlight: true,
              };
            }
            return {
              text: t`${org} writes back that the role "is no longer available." You read it three times. It does not change.`,
              effects: { stress: 6, happiness: -6 },
              flags: { rescinded: true },
              memory: t`An offer from ${org} was rescinded after you negotiated.`,
              tone: 'brutal' as const,
              highlight: true,
            };
          },
        },
        say('decline', t('Decline and keep searching'), t('You decide this is not the job you want. You send five more applications that night.'), {
          effects: { stress: 3 },
          applications: 5,
          memory: t('You turned down an early offer to keep looking.'),
          tone: 'serious',
        }),
      ];
    },
  }),
];

/** Deterministic employer for an offer, so the narration and the outcome agree. */
function offerOrg(state: { seed: number; time: { year: number } }, salt: number): string {
  return ORGS[(state.seed + state.time.year * 7 + salt * 5) % ORGS.length] as string;
}

function offerRole(state: { seed: number; character: { majorId: Parameters<typeof majorById>[0] } }): string {
  const roles = majorById(state.character.majorId).roles;
  return roles[state.seed % roles.length] ?? t('Associate');
}

export { ORGS };
