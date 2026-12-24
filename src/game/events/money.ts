import { backgroundById } from '../backgrounds';
import { expenseCost, formulaPct, scholarshipAward, scholarshipChance, splitAward } from '../formulas';
import { JOBS } from '../jobs';
import { dollars, gpaText } from '../text';
import { hasTrait } from '../traits';
import { ev, say, who } from './helpers';
import type { Choice, GameEvent } from './types';

import { t } from '../../i18n/text';
export const moneyEvents: GameEvent[] = [
  ev({
    id: 'water-bottle',
    title: t('You forgot your water bottle'),
    weight: 4,
    categories: ['money'],
    focuses: ['life', 'midterm', 'finals'],
    location: 'store',
    narration: () =>
      t`The lecture hall is dry as a policy. Your water bottle is in a room you are not in.\n\nThe campus store cooler hums beside a handwritten card: bottled water, $4.79. The fountain is a hike and a rumor.`,
    choices: () => [
      say('buy', t('Buy the water'), t('You pay $4.79 for something that fell from the sky last week. You are hydrated and a little insulted.'), {
        effects: { money: -4.79, health: 2, happiness: -1 },
        tone: 'funny',
        memory: t('You bought a $4.79 bottle of water.'),
      }),
      say('walk', t('Walk twenty minutes to a cheaper store'), t('The corner shop off campus sells the same water for $1.29. You spend the time and a little dignity. Your legs file it under exercise.'), {
        effects: { money: -1.29, energy: -6, health: 2, stress: 1 },
        tone: 'warm',
      }),
      {
        id: 'fountain',
        label: t('Drink from the water fountain'),
        detail: t('Free. The fountain has a personality.'),
        resolve: ({ rng }) => {
          if (rng.chance(0.14)) {
            return {
              text: t('The fountain tastes like a pipe that has known things. By evening you are intimate with the campus clinic\'s bathroom. The water was free. The night was not.'),
              effects: { health: -14, energy: -8, stress: 4, happiness: -3 },
              memory: t('The free fountain collected a toll.'),
              tone: 'funny',
            };
          }
          return {
            text: t('You drink. It is cold and slightly metallic and costs nothing. A small victory, unposted.'),
            effects: { health: 1, happiness: 2, stress: -1 },
            tone: 'warm',
          };
        },
      },
      say('thirst', t('Stay thirsty'), t('You are a martyr for a principle the bursar will never hear about. Your headache arrives on time.'), {
        effects: { health: -3, stress: 2, happiness: -1 },
        tone: 'funny',
      }),
    ],
  }),
  ev({
    id: 'textbook',
    title: t('Required'),
    weight: 4,
    categories: ['money', 'academic'],
    focuses: ['life'],
    terms: ['fall', 'spring'],
    location: 'store',
    narration: (s) => {
      const price = s.character.backgroundId === 'wealthy' ? 86 : 64;
      return t`The bookstore has shrink-wrapped a paperback that also exists as a PDF the professor "cannot technically recommend."\n\nRequired text: ${dollars(price)}. Used: almost the same, plus someone else's despair in the margins.`;
    },
    choices: (s) => {
      const price = s.character.backgroundId === 'wealthy' ? 86 : 64;
      return [
        say('buy', t`Buy it for ${dollars(price)}`, t('You own the book. The first chapter is a definition of a word you already use. Still, you can follow along, which is not nothing.'), {
          effects: { money: -price, termScore: 4, stress: 2 },
          tone: 'serious',
        }),
        say('pdf', t('Find a dubious PDF'), t('The scan is crooked and missing chapter nine. You learn around the hole. Your conscience and your wallet split the difference.'), {
          effects: { termScore: 2, stress: 2, money: 0, happiness: -1 },
          memory: t('You did not buy the required book.'),
          tone: 'funny',
        }),
        say('library', t('Camp the library copy'), t('Two-hour checkout. You take notes like a person stealing fire. It works if you actually go back.'), {
          effects: { termScore: 3, energy: -4, stress: 3 },
          tone: 'warm',
        }),
        say('skip', t('Decide you will "figure it out"'), t('You will not figure it out. The exam is written by someone who has read the book.'), {
          effects: { termScore: -6, stress: -1 },
          tone: 'brutal',
        }),
      ];
    },
  }),
  ev({
    id: 'laptop-dies',
    title: t('The laptop makes a sound'),
    weight: 3,
    once: true,
    categories: ['money', 'academic'],
    focuses: ['life', 'midterm'],
    years: [1, 2, 3],
    location: (s) => (s.housing.kind === 'apartment' ? 'apartment' : 'dorm'),
    narration: () =>
      t`Your laptop clicks, sighs, and becomes a very expensive cutting board.\n\nThe campus store repair desk offers a look of practiced sorrow and a number that is not sorrow.`,
    choices: (s) => {
      const bg = backgroundById(s.character.backgroundId);
      return [
        {
          id: 'replace',
          label: t('Replace it'),
          detail: t('Fast. Expensive. Debt is standing by.'),
          disabled: () => null,
          resolve: ({ rng }) => {
            const cost = 740;
            if (s.money > cost + 200) {
              return {
                text: t`You buy a refurbished machine for ${dollars(cost)}. It is uglier than the dead one and alive, which is the feature that matters.`,
                effects: { money: -cost, stress: 4, termScore: 1 },
                memory: t('Your laptop died and you replaced it.'),
                tone: 'serious' as const,
              };
            }
            if (rng.chance(bg.emergency)) {
              return {
                text: t`You cannot cover ${dollars(cost)}. You call home expecting nothing useful and receive, this once, a wire. The relief is so sharp it embarrasses you.`,
                effects: { money: 0, stress: -4, happiness: 3 },
                flags: { familyLaptop: true },
                memory: t('Your family caught you when the laptop died.'),
                tone: 'warm' as const,
                highlight: true,
              };
            }
            return {
              text: t`The card can do ${dollars(cost)} only by becoming a different kind of problem. You put the laptop on credit. It boots. So does the interest.`,
              effects: { debt: cost + 40, stress: 8, termScore: 1 },
              memory: t('A dead laptop joined your debt.'),
              tone: 'brutal' as const,
              highlight: true,
            };
          },
        },
        say('library', t('Use the library computers'), t('You book seats, you lose files, you learn the particular humility of a two-hour login. Your grades dip and do not collapse.'), {
          effects: { termScore: -3, stress: 5, energy: -4, skills: 1 },
          memory: t('You finished the month on library computers.'),
          tone: 'serious',
          highlight: true,
        }),
        say('borrow', t('Borrow until you can think'), t('A classmate lends you a machine with a sticker that says NO FOOD and a desktop photo of a dog. You are careful with both.'), {
          effects: { termScore: -1, social: 3, stress: 3 },
          ties: 1,
          rel: [{ who: 'friend', affection: 5, trust: 4, memory: t('They lent you a laptop.') }],
          tone: 'warm',
        }),
      ];
    },
  }),
  ev({
    id: 'printing',
    title: t('The printer demands tribute'),
    weight: 3,
    categories: ['money'],
    focuses: ['life', 'midterm', 'finals'],
    location: 'library',
    narration: () =>
      t`Your professor wants a hard copy "to be kind to their eyes." The library printer wants $0.12 a page and a blood oath.\n\nPage twelve jams. The queue behind you has become a community.`,
    choices: () => [
      say('pay', t('Pay and print'), t('Five dollars later you hold a warm essay. A stranger helps you clear the jam. For thirty seconds, campus is a village.'), {
        effects: { money: -5, termScore: 2, social: 2 },
        tone: 'warm',
      }),
      say('email', t('Email it and risk the policy'), t('You send a PDF with a polite sentence. The professor replies that this is not what they asked, and then accepts it. Power is inconsistent.'), {
        effects: { termScore: 1, stress: 2, reputation: -1 },
        tone: 'funny',
      }),
      say('rewrite', t('Cut it until it is shorter'), t('You print six pages instead of fourteen. The argument gets better by accident. The printer still jams, out of principle.'), {
        effects: { money: -2, termScore: 3, skills: 1 },
        tone: 'warm',
      }),
    ],
  }),
  // Final project: substantially revised (Scholarship Opportunity). The id is kept so saves
  // that already saw the old version do not see it again.
  ev({
    id: 'scholarship',
    title: t('Scholarship Opportunity'),
    weight: 5,
    once: true,
    categories: ['money', 'academic'],
    focuses: ['life'],
    years: [2, 3],
    requires: [
      { path: 'gpa', op: '>=', value: 3.0 },
      { path: 'character.backgroundId', op: '!=', value: 'wealthy' },
    ],
    image: '/art/events/scholarship.webp',
    location: 'office',
    weather: 'golden',
    narration: (s) => {
      const award = scholarshipAward(s.character.backgroundId);
      return t`Calder Financial Aid has opened applications for a departmental scholarship: ${dollars(award)} for students with a GPA of 3.0 or higher. Your ${gpaText(s.gpa)} qualifies.\n\nThe application is a 500-word essay due Friday. A faculty letter is optional but "strongly encouraged."`;
    },
    choices: (s) => {
      const award = scholarshipAward(s.character.backgroundId);
      const resolve = (withLetter: boolean): Choice['resolve'] => ({ state, rng }) => {
        if (rng.chance(scholarshipChance(state, withLetter))) {
          const split = splitAward(state.debt, award);
          return {
            text: t`The email starts with "Congratulations." The ${dollars(award)} goes to your balance first${split.money > 0 ? t`, and ${dollars(split.money)} lands in your account` : ''}. You read it twice and then call someone.`,
            effects: { debt: split.debt, money: split.money, stress: -3, happiness: 8, energy: -6 },
            memory: t`You won a ${dollars(award)} scholarship.`,
            tone: 'warm',
            highlight: true,
          };
        }
        return {
          text: t('The committee thanks you for a "competitive application." The award goes to someone else. The essay was good, and it is now a file you can reuse.'),
          effects: { stress: 3, happiness: -3, energy: -6 },
          memory: t('You applied for a scholarship and did not get it.'),
          tone: 'serious',
        };
      };
      const mentor = who(s, 'mentor');
      return [
        {
          id: 'essay',
          label: t('Write the essay and apply'),
          detail: t`About a ${formulaPct(scholarshipChance(s, false))} chance.`,
          resolve: resolve(false),
        },
        {
          id: 'letter',
          label: t`Ask Prof. ${mentor.person.name.split(' ').slice(-1)[0]} for a letter, then apply`,
          detail: t`About a ${formulaPct(scholarshipChance(s, true))} chance with the letter.`,
          disabled: (state) => (state.cast.mentor.affection >= 8 ? null : t('Your professor does not know you well enough to write a letter yet.')),
          resolve: resolve(true),
        },
        say('skip', t('Do not apply'), t('You decide the week cannot hold one more deadline. You let the application close.'), {
          effects: { stress: -1 },
          tone: 'serious',
        }),
      ];
    },
  }),
  // Final project.
  ev({
    id: 'unexpected-expense',
    title: t('Unexpected Expense'),
    weight: 4,
    categories: ['money'],
    focuses: ['life', 'midterm'],
    terms: ['fall', 'spring'],
    requires: [{ path: 'flags.expenseYear', op: '!=', value: { ref: 'time.year' } }],
    image: '/art/events/unexpected-expense.webp',
    location: (s) => (s.character.hasCar ? 'street' : 'store'),
    narration: (s) => {
      const cost = expenseCost(s);
      return s.character.hasCar
        ? t`Your car makes a grinding noise at a stoplight and then refuses to make any noise at all. The mechanic is apologetic and specific: ${dollars(cost)}, and it needs to be done this week.`
        : t`Your phone slides off a bench and lands screen-first. The repair counter quotes ${dollars(cost)} for a new screen, and your two-factor login lives on that phone.`;
    },
    choices: (s) => {
      const cost = expenseCost(s);
      const year = s.time.year;
      const bg = backgroundById(s.character.backgroundId);
      const disciplined = hasTrait(s, 'disciplined');
      return [
        say('pay', t`Pay ${dollars(cost)} from savings`, t('You pay it and move on. The number in your account gets smaller, and that is the end of it.'), {
          effects: { money: -cost, stress: disciplined ? 0 : 3 },
          flags: { expenseYear: year },
          tone: 'serious',
        }, {
          disabled: (state) => (state.money >= cost ? null : t('You do not have enough saved.')),
          detail: disciplined ? t('Disciplined: you had an emergency fund for exactly this.') : undefined,
        }),
        {
          id: 'home',
          label: t('Ask your family for help'),
          detail: t`Depends on your family's situation (${formulaPct(bg.emergency)}).`,
          resolve: ({ rng }) => {
            if (rng.chance(bg.emergency)) {
              return {
                text: t`You call home and explain. There is a pause, and then the money arrives with a text that says "be more careful." You are, for now.`,
                effects: { stress: -2 },
                flags: { expenseYear: year },
                memory: t('Your family covered an unexpected bill.'),
                tone: 'warm' as const,
              };
            }
            return {
              text: t`Your family wants to help and cannot this month. You put the ${dollars(cost)} on a card and try not to think about the interest.`,
              effects: { stress: 6, debt: cost },
              flags: { expenseYear: year },
              memory: t('An unexpected bill went onto your debt.'),
              tone: 'brutal' as const,
            };
          },
        },
        say('card', t('Put it on a credit card'), t`The card covers it. The statement will cover you, with a ${dollars(25)} fee for the privilege.`, {
          effects: { debt: cost + 25, stress: 4 },
          flags: { expenseYear: year },
          tone: 'serious',
        }),
      ];
    },
  }),
  ev({
    id: 'family-wire',
    title: t('The account blinks red'),
    weight: 4,
    categories: ['money'],
    focuses: ['life', 'summer', 'midterm'],
    when: (s) => s.money < 90 && s.flags.brokeYear !== s.time.year,
    location: (s) => (s.housing.kind === 'apartment' ? 'apartment' : 'dorm'),
    narration: (s) =>
      t`Rent, food, and a fee you do not remember agreeing to have arranged a meeting in your bank app.\n\nYou are at ${dollars(s.money)}. The group chat is discussing a birthday dinner you cannot attend without performing a crime against your future.`,
    choices: (s) => {
      const bg = backgroundById(s.character.backgroundId);
      return [
        {
          id: 'call',
          label: t('Call home'),
          resolve: ({ rng }) => {
            const help = Math.round(400 + bg.emergency * 2200);
            if (rng.chance(bg.emergency)) {
              return {
                text: t`You call. There is a pause that costs everyone something. Then ${dollars(help)} arrives with a text that says "we love you" and does not mention the pause. You sit on the floor anyway.`,
                effects: { money: help, stress: -6, happiness: 2 },
                memory: t('Your family sent money, and it was not simple.'),
                tone: 'serious',
                highlight: true,
                flags: { brokeYear: s.time.year },
              };
            }
            return {
              text: t('You call. They love you in complete sentences and cannot move the number. You tell them you are fine, which is a kind of fiction you both agree to hold.'),
              effects: { stress: 6, happiness: -3 },
              memory: t('You called home. The money was not there.'),
              tone: 'brutal',
              highlight: true,
              flags: { brokeYear: s.time.year },
            };
          },
        },
        say('shift', s.job ? t('Pick up every extra shift') : t('Take the first job that answers'), s.job
          ? t('You work until your shoes hurt. The account climbs out of the red by its fingernails.')
          : t('You take hours at the dining hall. The hairnet is humbling. The paycheck is a fact.'), {
          effects: { money: s.job ? 260 : 180, stress: 7, energy: -8, termScore: -3, skills: 1 },
          job: s.job ?? JOBS.dining,
          memory: t('You worked your way through a bad week.'),
          tone: 'serious',
          flags: { brokeYear: s.time.year },
        }),
        say('cut', t('Cancel the life that costs money'), t('You eat rice, skip the dinner, and walk. It is dreary and effective. A friend notices and does not make it a thing.'), {
          effects: { money: 40, happiness: -4, stress: 3, health: -2 },
          rel: [{ who: 'friend', affection: 3, memory: t('They noticed you were cutting everything.') }],
          tone: 'brutal',
          flags: { brokeYear: s.time.year },
        }),
        say('card', t('Let the card take it'), t('The purchase goes through. Somewhere an interest rate wakes up, stretches, and gets to work.'), {
          effects: { debt: 320, stress: 5, happiness: 1 },
          tone: 'serious',
          flags: { brokeYear: s.time.year },
        }),
      ];
    },
  }),
  ev({
    id: 'meal-deal',
    title: t('The eleven-dollar student meal'),
    weight: 3,
    categories: ['money', 'health'],
    focuses: ['life'],
    location: 'dining',
    narration: () =>
      t`The dining hall poster says FUEL YOUR FUTURE. The future, today, is a chicken bowl for $11.40 that arrived tired.\n\nYour stomach is not interested in the brand voice.`,
    choices: () => [
      say('buy', t('Buy the bowl'), t('It is food. It is not an experience. You stop being angry at inanimate objects, which is growth.'), {
        effects: { money: -11.4, health: 3, energy: 4, happiness: -1 },
        tone: 'funny',
      }),
      say('cook', t('Cook the sad groceries you have'), t('Pasta, egg, hot sauce, pride. The apartment smells like a person who is trying. You feel oddly fond of yourself.'), {
        effects: { money: -3, health: 2, happiness: 3, energy: -2 },
        tone: 'warm',
        memory: t('You cooked instead of paying campus prices.'),
      }),
      {
        id: 'skip-meal',
        label: t('Skip it'),
        resolve: ({ rng }) => {
          const muffin = rng.chance(0.3);
          return {
            text: muffin
              ? t('You skip dinner and then buy a $7 coffee and a sad muffin at 10 p.m., which is a more expensive way to be hungry.')
              : t('You drink water and call it a plan. By morning you are unfun and functional.'),
            effects: { health: -4, happiness: -3, stress: 2, money: muffin ? -9 : 0 },
            tone: 'brutal' as const,
          };
        },
      },
    ],
  }),
];
