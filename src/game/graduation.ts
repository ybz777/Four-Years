import { t } from '../i18n/text';
import { marked } from './daily/state';
import { majorById } from './majors';
import { contacts } from './npc/world';
import type { Ending, GameState } from './types';
import { degreeFor, honorsFor, institutionOf, type HonorRule, type Institution } from './world';

export type Standing = 'honors' | 'standard' | 'struggled' | 'none';

export interface Graduation {
  institution: Institution;
  name: string;
  graduated: boolean;
  standing: Standing;
  degree: string;
  major: string;
  gpa: number | null;
  honors: HonorRule | null;
  /** Commencement date as [year, month, day]. */
  date: [number, number, number];
  classOf: number;
  title: string;
  story: string[];
  employment: string;
  people: string[];
  finances: string;
  achievements: string[];
}

/** Whether this life ended in a degree. Older saves without an outlook fall back to the rules. */
export function didGraduate(state: GameState, ending: Ending): boolean {
  if (ending.kind === 'death' || ending.kind === 'dismissed') return false;
  if (state.outlook) return state.outlook.graduated;
  if (typeof state.flags.graduated === 'boolean') return state.flags.graduated;
  const rules = institutionOf(state).academics;
  return (ending.gpa ?? 0) >= rules.graduationGpa && ending.credits >= rules.graduationCredits;
}

function standingOf(state: GameState, gpa: number | null, graduated: boolean, honors: HonorRule | null): Standing {
  if (!graduated) return 'none';
  if (honors) return 'honors';
  const rough = (gpa ?? 0) < 2.5 || state.probation || state.terms.some((term) => term.gpa < 2);
  return rough ? 'struggled' : 'standard';
}

function storyFor(state: GameState, ending: Ending, inst: Institution, standing: Standing, honors: HonorRule | null): string[] {
  if (standing === 'none') {
    return [
      t`Four years at ${inst.name}, and the diploma stayed on the other side of the stage.`,
      t('The degree is missing. The years still happened, and you were there for all of them.'),
    ];
  }
  const lines: string[] = [];
  if (standing === 'honors' && honors) {
    lines.push(t`After four years of hard work, late nights, and an alarming amount of coffee, you graduated from ${inst.name} ${honors.name}.`);
  } else if (standing === 'struggled') {
    lines.push(t`It was not pretty. There were bad semesters, close calls, and at least one exam you would like erased from history. You graduated from ${inst.name} anyway.`);
  } else {
    lines.push(t`After four years of hard work, late nights, questionable decisions, and questionable financial management, you finally graduated from ${inst.name}.`);
  }
  if (ending.kind === 'employed') {
    lines.push(state.flags.earlyOfferEmployer
      ? t('You also secured a job before graduation.')
      : t`You also landed a job at ${ending.employer ?? ''}.`);
    lines.push(t('Not bad.'));
  } else if (ending.kind === 'gradschool') {
    lines.push(t('And somehow you decided you wanted more school. Graduate school awaits.'));
  } else if (ending.kind === 'unemployed') {
    lines.push(t('The job hunt is still going. The degree, at least, is yours to keep.'));
  } else {
    lines.push(t('What comes next does not have a title yet. You have a diploma and a little time to figure it out.'));
  }
  return lines;
}

function titleFor(ending: Ending, standing: Standing): string {
  if (standing === 'none') return t('Without the diploma');
  if (standing === 'honors') return t('Graduated with honors');
  if (ending.kind === 'employed') return t('Graduated and hired');
  if (standing === 'struggled') return t('Graduated the hard way');
  return t('Graduated');
}

function employmentFor(ending: Ending): string {
  if (ending.kind === 'employed') return t`Employed: ${ending.role ?? ''} at ${ending.employer ?? ''}`;
  if (ending.kind === 'gradschool') return t`Graduate school: ${ending.program ?? ending.outcome}`;
  if (ending.kind === 'unemployed') return t('Unemployed and still applying');
  return ending.outcome;
}

function peopleFor(state: GameState): string[] {
  const names: string[] = [];
  for (const person of Object.values(state.cast)) {
    if (person.known && person.status !== 'ended' && person.affection >= 20) names.push(person.name);
  }
  const friends = contacts(state).filter((n) => !n.cast && !n.gone && n.bond.affection >= 20).sort((a, b) => b.bond.affection - a.bond.affection);
  for (const npc of friends) names.push(npc.name);
  return names.slice(0, 5);
}

function financesFor(ending: Ending): string {
  if (ending.debt <= 0 && ending.money >= 2000) return t('Debt-free with money in the bank');
  if (ending.debt <= 0) return t('Debt-free');
  if (ending.debt < 20000) return t('A manageable amount of debt');
  if (ending.debt < 60000) return t('Carrying a serious student loan');
  return t('Deep in student debt');
}

function achievementsFor(state: GameState, honors: HonorRule | null): string[] {
  const list: string[] = [];
  if (honors) list.push(honors.name);
  if (marked(state, 'scholarship')) list.push(t('Won a scholarship'));
  if (state.research) list.push(t('Contributed to research'));
  if (marked(state, 'club-officer')) list.push(t('Elected club officer'));
  if (state.flags.earlyOfferEmployer) list.push(t('Landed a job offer before graduation'));
  if (state.internships.length) list.push(t`Completed ${state.internships.length} internships`);
  if (state.projects >= 3) list.push(t`Finished ${state.projects} projects`);
  if (state.jobsHeld.length) list.push(t('Worked while studying'));
  if (state.clubs.length) list.push(t`Member of ${state.clubs[0]}`);
  const best = state.terms.reduce((top, term) => Math.max(top, term.gpa), 0);
  if (best >= 3.9) list.push(t('Earned a near-perfect semester'));
  return list.slice(0, 6);
}

/** Everything the graduation sequence and diploma show, derived from the finished life. */
export function graduationOf(state: GameState): Graduation | null {
  const ending = state.ending;
  if (!ending) return null;
  const inst = institutionOf(state);
  const graduated = didGraduate(state, ending);
  const gpa = ending.gpa;
  const goodStanding = !state.record && !state.flags.conductWarning;
  const honors = honorsFor(inst, gpa, graduated, goodStanding);
  const standing = standingOf(state, gpa, graduated, honors);
  const classOf = inst.diploma.firstYear + 4;
  return {
    institution: inst,
    name: state.character.name,
    graduated,
    standing,
    degree: degreeFor(inst, state.character.majorId),
    major: majorById(state.character.majorId).name,
    gpa,
    honors,
    date: [classOf, 5, 16],
    classOf,
    title: titleFor(ending, standing),
    story: storyFor(state, ending, inst, standing, honors),
    employment: employmentFor(ending),
    people: peopleFor(state),
    finances: financesFor(ending),
    achievements: achievementsFor(state, honors),
  };
}
