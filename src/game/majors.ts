import type { MajorId } from './types';

import { t } from '../i18n/text';
export interface MajorDef {
  id: MajorId;
  name: string;
  blurb: string;
  difficulty: number;
  market: number;
  gradMin: number;
  exam: string;
  project: string;
  roles: string[];
  programs: { degree: string; name: string }[];
}

export const MAJORS: MajorDef[] = [
  {
    id: 'cs',
    name: t('Computer Science'),
    blurb: t('The department calls it a way of thinking. The job posts want three years of it already.'),
    difficulty: 7,
    market: 0.12,
    gradMin: 3.35,
    exam: t('a data-structures exam with one question that is actually five'),
    project: t('a program specified only as "make it elegant"'),
    roles: [t('Junior developer'), t('QA analyst'), t('Implementation associate'), t('IT analyst')],
    programs: [
      { degree: t("Master's"), name: t('Computer Science') },
      { degree: t('PhD'), name: t('Computer Science') },
    ],
  },
  {
    id: 'engineering',
    name: t('Engineering'),
    blurb: t('Problem sets that do not care about your shift, your sleep, or your sense of self.'),
    difficulty: 8,
    market: 0.38,
    gradMin: 3.3,
    exam: t('a thermodynamics exam that hums like a threat'),
    project: t('a design review where the bridge works and the group does not'),
    roles: [t('Design engineer'), t('Field engineer'), t('Quality associate'), t('Project coordinator')],
    programs: [
      { degree: t("Master's"), name: t('Engineering') },
      { degree: t('PhD'), name: t('Engineering') },
    ],
  },
  {
    id: 'business',
    name: t('Business'),
    blurb: t('A major about people, taught mostly through slide decks about synergy.'),
    difficulty: 4,
    market: 0.22,
    gradMin: 3.25,
    exam: t('a case study in which every answer is "it depends" and only one depends correctly'),
    project: t('a group pitch with too many buzzwords and one useful sentence'),
    roles: [t('Operations coordinator'), t('Sales development rep'), t('Analyst'), t('Account associate')],
    programs: [
      { degree: t("Master's"), name: t('Business Administration') },
      { degree: t("Master's"), name: t('Finance') },
    ],
  },
  {
    id: 'psychology',
    name: t('Psychology'),
    blurb: t('You learn why everyone is like this. You remain, inconveniently, like this.'),
    difficulty: 5,
    market: 0.02,
    gradMin: 3.4,
    exam: t('a methods exam about whether the study you invented would pass a review board'),
    project: t('a research writeup on a question people answer while lying'),
    roles: [t('Research coordinator'), t('Case aide'), t('HR coordinator'), t('Behavioral technician')],
    programs: [
      { degree: t("Master's"), name: t('Psychology') },
      { degree: t('PhD'), name: t('Psychology') },
      { degree: t('Professional'), name: t('Social Work') },
    ],
  },
  {
    id: 'biology',
    name: t('Biology'),
    blurb: t('Memorize the cell. Then memorize the tuition. Both divide faster than you do.'),
    difficulty: 7,
    market: -0.05,
    gradMin: 3.4,
    exam: t('an exam that asks you to redraw a pathway from memory and faith'),
    project: t('a lab report where the data is shy and the conclusion cannot be'),
    roles: [t('Lab technician'), t('Clinical research assistant'), t('Quality associate'), t('Medical scribe')],
    programs: [
      { degree: t("Master's"), name: t('Biology') },
      { degree: t('PhD'), name: t('Biology') },
      { degree: t('Professional'), name: t('Public Health') },
    ],
  },
  {
    id: 'communications',
    name: t('Communications'),
    blurb: t('You get very good at saying something. A portal then asks you to prove you exist.'),
    difficulty: 4,
    market: 0.05,
    gradMin: 3.2,
    exam: t('a theory exam about messages, audiences, and the group chat you muted'),
    project: t('a campaign for a client who is, spiritually, a student club'),
    roles: [t('Communications coordinator'), t('Social media associate'), t('Junior producer'), t('Account coordinator')],
    programs: [
      { degree: t("Master's"), name: t('Communications') },
      { degree: t("Master's"), name: t('Journalism') },
    ],
  },
  {
    id: 'art',
    name: t('Art'),
    blurb: t('Critique is brutal and, on the good days, the most honest hour on campus.'),
    difficulty: 3,
    market: -0.28,
    gradMin: 3.15,
    exam: t('a critique that is not an exam and is worse'),
    project: t('a body of work that does not fit in a slide deck, which you still must make'),
    roles: [t('Studio assistant'), t('Junior designer'), t('Gallery assistant'), t('Production assistant')],
    programs: [
      { degree: t('MFA'), name: t('Studio Art') },
      { degree: t("Master's"), name: t('Art Education') },
    ],
  },
  {
    id: 'economics',
    name: t('Economics'),
    blurb: t('Incentives, models, and a career fair where everyone nods at the same time.'),
    difficulty: 6,
    market: 0.18,
    gradMin: 3.35,
    exam: t('a problem set that was elegant until the last question grew teeth'),
    project: t('a paper on a market that has never met your landlord'),
    roles: [t('Research assistant'), t('Analyst'), t('Consulting associate'), t('Policy aide')],
    programs: [
      { degree: t("Master's"), name: t('Economics') },
      { degree: t('PhD'), name: t('Economics') },
      { degree: t('Professional'), name: t('Public Policy') },
    ],
  },
  {
    id: 'history',
    name: t('History'),
    blurb: t('You can explain how the present got here. The rent is still due on Friday.'),
    difficulty: 5,
    market: -0.18,
    gradMin: 3.3,
    exam: t('an essay exam with three hours and a prompt the size of a century'),
    project: t('a research paper that starts as a question and ends as a pile of notes'),
    roles: [t('Research assistant'), t('Archives assistant'), t('Editorial assistant'), t('Program coordinator')],
    programs: [
      { degree: t("Master's"), name: t('History') },
      { degree: t('PhD'), name: t('History') },
      { degree: t("Master's"), name: t('Education') },
    ],
  },
  {
    id: 'political-science',
    name: t('Political Science'),
    blurb: t('Institutions, theories, and a student government that is somehow less functional.'),
    difficulty: 5,
    market: -0.06,
    gradMin: 3.3,
    exam: t('an exam about power that does not mention your group project'),
    project: t('a policy memo nobody in power requested'),
    roles: [t('Legislative aide'), t('Research associate'), t('Organizer'), t('Paralegal')],
    programs: [
      { degree: t("Master's"), name: t('Political Science') },
      { degree: t('Professional'), name: t('Public Policy') },
      { degree: t('Professional'), name: t('Law') },
    ],
  },
  {
    id: 'undeclared',
    name: t('Undeclared'),
    blurb: t('An honest major. The university treats it like a clerical error with a dining plan.'),
    difficulty: 4,
    market: -0.35,
    gradMin: 3.5,
    exam: t('a gen-ed exam in a subject you may never see again'),
    project: t('a reflection essay, which is a kind of dare'),
    roles: [t('Coordinator'), t('Assistant'), t('Customer specialist')],
    programs: [{ degree: t("Master's"), name: t('Liberal Studies') }],
  },
];

const BY_ID = new Map(MAJORS.map((major) => [major.id, major]));

export function majorById(id: MajorId): MajorDef {
  const major = BY_ID.get(id);
  if (!major) throw new Error(`Unknown major ${id}`);
  return major;
}
