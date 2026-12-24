import type { Archetype, GameState } from './types';
import { dollars, gpaText } from './text';

import { t } from '../i18n/text';
export function conditionLine(state: GameState): string {
  if (state.death) return t('The week stops here.');
  if (state.stats.health < 32) return t('You feel genuinely unwell.');
  if (state.pregnant) return t('You are carrying more than a schedule.');
  if (state.child) return t('A future person is already rearranging the plan.');
  if (state.stats.stress > 82 && state.money < 150) return t('Broke, and buzzing with it.');
  if (state.stats.stress > 82) return t('Your jaw hurts from not unclenching.');
  if (state.money < 40) return t('Your account is mostly a rumor.');
  if (state.probation) return t('The university is watching your grades with a polite expression.');
  if (state.stats.happiness > 76 && state.stats.stress < 42) return t('For a moment, it feels like the brochure.');
  if (state.stage === 'dating' || state.stage === 'serious') return t('Someone texts you back on purpose.');
  if (state.job) return t('You work. The syllabus does not care.');
  if (state.stats.happiness < 34) return t('The weeks taste like cardboard.');
  if (state.stats.energy < 25) return t('You are upright. That is the achievement.');
  return t('You are enrolled, which is not the same thing as okay.');
}

export function bondWord(affection: number): string {
  if (affection > 70) return t('Close');
  if (affection > 40) return t('Warm');
  if (affection > 12) return t('Familiar');
  if (affection > -12) return t('Unsteady');
  return t('Strained');
}

export function archetypeLabel(archetype: Archetype): string {
  switch (archetype) {
    case 'genuine':
      return t('Actually your friend');
    case 'casual':
      return t('Around, pleasantly');
    case 'network':
      return t('Would love to connect');
    case 'party':
      return t('Knows you after dark');
    case 'academic':
      return t('Study ally');
    case 'romantic':
      return t('Romantic');
    case 'manipulative':
      return t('Keeps needing things');
    case 'mentor':
      return t('Mentor');
    case 'awkward':
      return t('Awkward, ongoing');
    case 'roommate':
      return t('Roommate');
    case 'former':
      return t('Former');
    default:
      return t('Someone');
  }
}

export function describeDeltas(before: GameState, after: GameState): string[] {
  const lines: string[] = [];
  const money = Math.round(after.money - before.money);
  if (Math.abs(money) >= 1) lines.push(money > 0 ? t`Money +${dollars(money)}` : t`Money −${dollars(-money)}`);
  const debt = Math.round(after.debt - before.debt);
  if (Math.abs(debt) >= 1) lines.push(debt > 0 ? t`Debt +${dollars(debt)}` : t`Debt −${dollars(-debt)}`);
  const pairs: [keyof GameState['stats'], string][] = [
    ['stress', t('Stress')],
    ['energy', t('Energy')],
    ['health', t('Health')],
    ['happiness', t('Mood')],
    ['social', t('Social')],
    ['skills', t('Skill')],
    ['network', t('Network')],
    ['reputation', t('Reputation')],
  ];
  for (const [key, label] of pairs) {
    const delta = Math.round(after.stats[key] - before.stats[key]);
    if (Math.abs(delta) >= 2) lines.push(`${label} ${delta > 0 ? '+' : '−'}${Math.abs(delta)}`);
  }
  const grades = Math.round(after.termScore - before.termScore);
  if (Math.abs(grades) >= 2 && after.time.term !== 'summer') {
    lines.push(grades > 0 ? t('Grades lift') : t('Grades slip'));
  }
  if (before.gpa !== after.gpa && after.gpa !== null) lines.push(t`GPA ${gpaText(after.gpa)}`);
  if (!before.job && after.job) lines.push(after.job.title);
  if (before.job && !after.job) lines.push(t('You stop working'));
  if (before.stage !== after.stage && after.stage === 'dating') lines.push(t('You are seeing someone'));
  if (before.stage !== after.stage && after.stage === 'ex') lines.push(t('A relationship ends'));
  return lines.slice(0, 5);
}
