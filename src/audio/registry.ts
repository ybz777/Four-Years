import { offerKind } from '../game/daily/careerChain';
import { isDailyEvent } from '../game/daily/events';
import { getEvent, hasEvent } from '../game/engine';
import type { Choice, GameEvent, Outcome } from '../game/events/types';
import { seasonFor } from '../game/locations';
import { restoreRng } from '../game/rng';
import type { ActivityId, Category, GameState, LocationId, PronounId } from '../game/types';
import { currentTurn } from '../game/week';
import type { AmbienceId, MusicMood, SfxId, VoiceId, VoiceTone } from './catalog';
import type { AmbienceMix } from './manager';

/** Semantic audio events. Game events and choices map onto these. */
export type AudioEvent =
  | 'event.academic'
  | 'event.paper'
  | 'event.meal'
  | 'event.awkward'
  | 'event.exam'
  | 'event.grades'
  | 'event.party'
  | 'event.social'
  | 'event.message'
  | 'event.call'
  | 'event.news'
  | 'event.danger'
  | 'event.hospital'
  | 'event.graduation'
  | 'event.offer'
  | 'event.rare'
  | 'event.arrival'
  | 'event.quiet'
  | 'choice.study'
  | 'choice.cram'
  | 'choice.write'
  | 'choice.paper'
  | 'choice.toast'
  | 'choice.joke'
  | 'choice.skip'
  | 'choice.party'
  | 'choice.go'
  | 'choice.social'
  | 'choice.message'
  | 'choice.call'
  | 'choice.work'
  | 'choice.rest'
  | 'choice.none'
  | 'event.invite'
  | 'event.interview'
  | 'event.rejected'
  | 'event.tired'
  | 'choice.rush'
  | 'choice.handshake';

export const AUDIO_EVENTS: Record<AudioEvent, SfxId | null> = {
  'event.academic': 'book-open',
  'event.paper': 'paper',
  'event.meal': 'glass',
  'event.awkward': 'awkward',
  'event.exam': 'exam',
  'event.grades': 'grade-reveal',
  'event.party': 'party-in',
  'event.social': 'footsteps',
  'event.message': 'message-in',
  'event.call': 'call',
  'event.news': 'news',
  'event.danger': 'dramatic',
  'event.hospital': 'hospital',
  'event.graduation': 'graduation',
  'event.offer': 'notify',
  'event.rare': 'rare',
  'event.arrival': 'door',
  'event.quiet': null,
  'choice.study': 'typing',
  'choice.cram': 'typing-fast',
  'choice.write': 'writing',
  'choice.paper': 'paper',
  'choice.toast': 'glass',
  'choice.joke': 'laugh',
  'choice.skip': 'absence',
  'choice.party': 'party-in',
  'choice.go': 'footsteps',
  'choice.social': 'door',
  'choice.message': 'message-out',
  'choice.call': 'call-out',
  'choice.work': 'typing',
  'choice.rest': null,
  'choice.none': null,
  'event.invite': 'invite',
  'event.interview': 'interview-invite',
  'event.rejected': 'career-reject',
  'event.tired': 'exhale',
  'choice.rush': 'study-rush',
  'choice.handshake': 'handshake',
};

interface EventProfile {
  enter?: AudioEvent;
  mood?: MusicMood;
}

/** Overrides for events whose categories do not say enough. */
const EVENTS: Record<string, EventProfile> = {
  'move-in': { enter: 'event.arrival', mood: 'everyday' },
  'apartment-august': { enter: 'event.arrival' },
  'moving-out': { enter: 'event.arrival' },
  'midterm-wall': { enter: 'event.exam' },
  'finals-night': { enter: 'event.exam' },
  'dropped-exam': { enter: 'event.rare' },
  'morning': { enter: 'event.rare' },
  'vague-spec': { enter: 'event.paper' },
  'printing': { enter: 'event.paper' },
  'renewal': { enter: 'event.paper' },
  'daily-assignment': { enter: 'event.paper' },
  'daily-hangout': { enter: 'event.arrival' },
  'meal-deal': { enter: 'event.meal' },
  'linkedin': { enter: 'event.awkward' },
  'awkward-date': { enter: 'event.awkward' },
  'reconciliation': { enter: 'event.message' },
  'daily-exam': { enter: 'event.exam' },
  'daily-grades': { enter: 'event.grades' },
  'probation-letter': { enter: 'event.news', mood: 'emotional' },
  'academic-warning': { enter: 'event.news', mood: 'emotional' },
  'daily-absence': { enter: 'event.message' },
  'daily-text': { enter: 'event.message' },
  'daily-invite': { enter: 'event.invite' },
  'daily-shift': { enter: 'event.message' },
  'cheerful-email': { enter: 'event.message' },
  'daily-family': { enter: 'event.call' },
  'party': { enter: 'event.party', mood: 'party' },
  // The choice that leads here already played the party entrance.
  'daily-party-night': { enter: 'event.quiet', mood: 'party' },
  'daily-party': { enter: 'event.arrival', mood: 'social' },
  'unexpected-expense': { enter: 'event.news' },
  'laptop-dies': { enter: 'event.news' },
  'package-theft': { enter: 'event.news' },
  'family-wire': { enter: 'event.news' },
  'daily-broke': { enter: 'event.news' },
  'medical-crisis': { enter: 'event.hospital', mood: 'emotional' },
  'pregnancy-decision': { enter: 'event.news', mood: 'emotional' },
  'prenatal': { enter: 'event.hospital', mood: 'emotional' },
  'clinic-sti': { enter: 'event.hospital', mood: 'emotional' },
  'breakup': { enter: 'event.quiet', mood: 'emotional' },
  'conflict': { mood: 'emotional' },
  'friend-crashout': { mood: 'emotional' },
  'friendship-conflict': { mood: 'emotional' },
  'underage-party-incident': { enter: 'event.danger', mood: 'emotional' },
  'getting-home': { enter: 'event.danger', mood: 'emotional' },
  'night-walk': { enter: 'event.danger', mood: 'emotional' },
  'public-incident': { enter: 'event.danger', mood: 'emotional' },
  'internship-offer': { enter: 'event.offer' },
  'graduation-job-offer': { enter: 'event.offer', mood: 'milestone' },
  'scholarship': { enter: 'event.offer' },
  'daily-opportunity': { enter: 'event.offer' },
  'ceremony': { enter: 'event.graduation', mood: 'milestone' },
  'crossroads': { enter: 'event.quiet', mood: 'milestone' },
  'daily-evening': { enter: 'event.quiet', mood: 'everyday' },
  'daily-break': { enter: 'event.quiet' },
  'daily-late': { enter: 'event.quiet', mood: 'everyday' },
  'daily-burnout': { enter: 'event.quiet', mood: 'emotional' },
  'intimacy': { enter: 'event.quiet', mood: 'warm' },
  'daily-career-fair': { enter: 'event.arrival', mood: 'everyday' },
  'daily-career-lead': { enter: 'event.offer' },
  'daily-career-invite': { enter: 'event.interview' },
  'daily-career-interview': { enter: 'event.arrival' },
  'daily-job-interview': { enter: 'event.interview' },
  'daily-job-offer': { enter: 'event.offer' },
  'daily-payday': { enter: 'event.offer' },
  'daily-missed-quiz': { enter: 'event.paper' },
  'daily-poor-grade': { enter: 'event.grades' },
  'daily-slump-warning': { enter: 'event.news', mood: 'emotional' },
  'daily-exhausted': { enter: 'event.tired', mood: 'emotional' },
  'daily-tired-exam': { enter: 'event.exam' },
  'daily-recover': { enter: 'event.quiet', mood: 'everyday' },
  'daily-research': { enter: 'event.offer' },
  'daily-research-letter': { enter: 'event.paper' },
  'daily-new-text': { enter: 'event.message' },
  'daily-romance-notice': { enter: 'event.arrival', mood: 'warm' },
  'daily-romance-ask': { enter: 'event.social', mood: 'warm' },
  'daily-romance-date': { enter: 'event.arrival', mood: 'warm' },
  'daily-romance-after': { enter: 'event.message', mood: 'warm' },
  'daily-romance-friction': { enter: 'event.awkward', mood: 'emotional' },
  'daily-romance-part': { enter: 'event.quiet', mood: 'emotional' },
  'daily-new-friend': { enter: 'event.arrival' },
  'daily-club-meeting': { enter: 'event.invite' },
  'daily-club-members': { enter: 'event.meal' },
  'daily-club-lead': { enter: 'event.invite' },
  'daily-low-balance': { enter: 'event.news' },
  'daily-missed-bill': { enter: 'event.news', mood: 'emotional' },
  'daily-late-fees': { enter: 'event.news', mood: 'emotional' },
};

const CATEGORY_ENTER: Record<Category, AudioEvent> = {
  academic: 'event.academic',
  social: 'event.social',
  dating: 'event.social',
  career: 'event.arrival',
  work: 'event.arrival',
  housing: 'event.arrival',
  money: 'event.quiet',
  health: 'event.quiet',
  risk: 'event.danger',
  warm: 'event.quiet',
};

const CATEGORY_MOOD: Record<Category, MusicMood> = {
  academic: 'study',
  social: 'social',
  dating: 'warm',
  career: 'everyday',
  work: 'everyday',
  housing: 'everyday',
  money: 'everyday',
  health: 'emotional',
  risk: 'emotional',
  warm: 'warm',
};

const LOCATION_MOOD: Partial<Record<LocationId, MusicMood>> = {
  party: 'party',
  graduation: 'milestone',
  library: 'study',
  lecture: 'study',
  clinic: 'emotional',
};

const LOCATION_AMBIENCE: Record<LocationId, AmbienceId> = {
  quad: 'campus',
  dorm: 'dorm',
  library: 'library',
  lecture: 'classroom',
  dining: 'cafeteria',
  store: 'office',
  apartment: 'dorm',
  career: 'crowd',
  party: 'party',
  street: 'street',
  cafe: 'cafe',
  graduation: 'crowd',
  clinic: 'clinic',
  office: 'office',
  bus: 'street',
};

const OUTDOOR = new Set<LocationId>(['quad', 'graduation', 'street', 'bus']);

function eventOf(state: GameState): GameEvent | null {
  return hasEvent(state.currentEventId) ? getEvent(state.currentEventId) : null;
}

export function musicFor(state: GameState): MusicMood {
  if (state.phase === 'ending' || state.phase === 'dead' || state.death) {
    const kind = state.ending?.kind;
    return state.death || kind === 'death' || kind === 'dismissed' ? 'emotional' : 'milestone';
  }
  if (state.currentEventId === 'dismissal-letter') return 'emotional';
  if (state.phase === 'outcome' && state.daily?.scene?.next === 'daily-party-night') return 'party';
  const event = eventOf(state);
  const profile = EVENTS[state.currentEventId];
  if (profile?.mood) return profile.mood;
  const place = LOCATION_MOOD[state.sceneLocation];
  if (place === 'party' || place === 'milestone') return place;
  const turn = currentTurn(state);
  const onBreak = state.time.term === 'summer' || (turn ? !turn.inSession : false);
  const category = event?.categories[0] ?? 'warm';
  const mood = CATEGORY_MOOD[category];
  if (mood === 'emotional' && category === 'health' && state.stats.health > 55 && state.sceneLocation !== 'clinic') return onBreak ? breakMood(state) : 'everyday';
  if (mood === 'emotional') return mood;
  if (onBreak) return breakMood(state);
  if (place && category !== 'dating') return place;
  if (mood === 'everyday' && state.stats.stress > 80) return 'emotional';
  return mood;
}

function breakMood(state: GameState): MusicMood {
  return state.time.term === 'summer' ? 'summer' : 'winter';
}

export function ambienceFor(state: GameState): AmbienceMix[] {
  if (state.phase === 'ending' || state.phase === 'dead' || state.death) return [];
  if (state.currentEventId === 'ceremony') return [{ id: 'crowd', level: 1 }];
  const place = state.sceneLocation;
  const outdoor = OUTDOOR.has(place);
  const weather = state.sceneWeather;
  const winter = seasonFor(state.time.term, state.time.week) === 'winter';
  let base = LOCATION_AMBIENCE[place];
  if (place === 'quad' && weather === 'night') base = 'night';
  if (place === 'quad' && (winter || weather === 'snow')) base = 'wind';
  const mix: AmbienceMix[] = [{ id: base, level: 1 }];
  if (weather === 'rain') mix.push({ id: 'rain', level: outdoor ? 0.9 : 0.35 });
  else if (outdoor && winter && base !== 'wind') mix.push({ id: 'wind', level: 0.5 });
  return mix;
}

export function enterEventFor(state: GameState): AudioEvent {
  if (state.currentEventId === 'dismissal-letter') return 'event.news';
  const event = eventOf(state);
  if (!event) return 'event.quiet';
  if (event.id === 'daily-career-verdict') {
    const run = state.daily?.chains?.active.find((r) => r.chain === 'career');
    return run && offerKind(state, run) !== 'rejected' ? 'event.offer' : 'event.rejected';
  }
  const profile = EVENTS[event.id];
  if (profile?.enter) return profile.enter;
  if (!isDailyEvent(event.id) && event.weight > 0 && event.weight <= 2) return 'event.rare';
  return CATEGORY_ENTER[event.categories[0] ?? 'warm'];
}

const ACTIVITY_CHOICE: Record<ActivityId, AudioEvent> = {
  free: 'choice.none',
  rest: 'choice.rest',
  study: 'choice.study',
  exercise: 'choice.go',
  hangout: 'choice.social',
  party: 'choice.party',
  club: 'choice.social',
  shift: 'choice.go',
  'job-hunt': 'choice.work',
  career: 'choice.work',
  project: 'choice.work',
  explore: 'choice.go',
  hobby: 'choice.rest',
  'call-home': 'choice.call',
  work: 'choice.go',
};

const CHOICE_WORDS: [RegExp, AudioEvent][] = [
  [/cram|all-?nighter|grind/, 'choice.cram'],
  [/note|write|journal|outline|essay/, 'choice.write'],
  [/letter|print|^sign$|paper/, 'choice.paper'],
  [/study|review|^read$|library/, 'choice.study'],
  [/party/, 'choice.party'],
  [/text|message|email|reply|^dm$/, 'choice.message'],
  [/call|phone/, 'choice.call'],
  [/^skip$/, 'choice.skip'],
  [/apply|code|leetcode|resume/, 'choice.work'],
  [/cook|dinner|lunch|coffee|drink|toast/, 'choice.toast'],
  [/^go|walk|join|attend|visit|show/, 'choice.go'],
  [/sleep|rest|stay|ignore|pass|later/, 'choice.rest'],
];

/** Daily choices whose meaning the activity alone does not capture. */
const DAILY_CHOICES: Record<string, AudioEvent> = {
  'daily-late.rush': 'choice.go',
  'daily-late.notes': 'choice.paper',
  'daily-exam.cram': 'choice.rush',
  'daily-exam.sleep': 'choice.write',
  'daily-exam.group': 'choice.write',
  'daily-exam.wing': 'choice.go',
  'daily-assignment.lastminute': 'choice.cram',
  'daily-assignment.extension': 'choice.message',
  'daily-absence.honest': 'choice.go',
  'daily-absence.ignore': 'choice.none',
  'daily-grades.tutor': 'choice.write',
  'daily-grades.avoid': 'choice.none',
  'daily-text.read': 'choice.none',
  'daily-party-night.mingle': 'choice.toast',
  'daily-party-night.dance': 'choice.joke',
  'daily-party-night.leave': 'choice.go',
  'daily-hangout.cheap': 'choice.go',
  'daily-grades.alone': 'choice.rush',
  'daily-evening.ahead': 'choice.rush',
  'daily-career-fair.circuit': 'choice.handshake',
  'daily-career-fair.one': 'choice.handshake',
  'daily-career-fair.cards': 'choice.paper',
  'daily-career-fair.early': 'choice.go',
  'daily-career-fair.skip': 'choice.none',
  'daily-career-lead.apply': 'choice.message',
  'daily-career-lead.resume': 'choice.rush',
  'daily-career-lead.recommend': 'choice.paper',
  'daily-career-invite.prepare': 'choice.rush',
  'daily-career-invite.mock': 'choice.social',
  'daily-career-interview.thorough': 'choice.rush',
  'daily-career-interview.research': 'choice.work',
  'daily-career-interview.practice': 'choice.write',
  'daily-career-interview.unprepared': 'choice.go',
  'daily-career-interview.late': 'choice.go',
  'daily-career-interview.cancel': 'choice.message',
  'daily-career-verdict.accept': 'choice.write',
  'daily-career-verdict.feedback': 'choice.message',
  'daily-job.apply': 'choice.paper',
  'daily-job-interview.ready': 'choice.handshake',
  'daily-job-interview.casual': 'choice.handshake',
  'daily-job-offer.accept': 'choice.write',
  'daily-exhausted.coffee': 'choice.cram',
  'daily-tired-exam.steady': 'choice.write',
  'daily-tired-exam.rush': 'choice.write',
  'daily-recover.friends': 'choice.toast',
  'daily-research.commit': 'choice.rush',
  'daily-research-letter.refer': 'choice.message',
  'daily-research-letter.letter': 'choice.paper',
  'daily-new-text.read': 'choice.none',
  'daily-club-members.dinner': 'choice.toast',
  'daily-club-lead.run': 'choice.handshake',
  'daily-missed-bill.pay': 'choice.paper',
};

const STORY_CHOICES: Record<string, AudioEvent> = {
  'midterm-wall.study': 'choice.rush',
  'group-project.carry': 'choice.rush',
  'career-fair.circuit': 'choice.handshake',
  'career-fair.one': 'choice.handshake',
};

export function choiceEventFor(event: GameEvent, choice: Choice, outcome: Outcome): AudioEvent {
  if (event.id === 'intimacy') return 'choice.none';
  const d = outcome.daily;
  if (d) {
    const known = DAILY_CHOICES[`${event.id}.${choice.id}`];
    if (known) return known;
    if (choice.id === 'joke') return d.meet ? 'choice.joke' : 'choice.none';
    if (d.skip) return 'choice.skip';
    if (d.reply) return 'choice.message';
    if (d.focus?.[0]) return ACTIVITY_CHOICE[d.focus[0]];
    if (d.with) return event.id === 'daily-hangout' ? 'choice.toast' : 'choice.social';
    if (d.meet) return 'choice.none';
    if (d.invite) return 'choice.message';
    return 'choice.none';
  }
  const story = STORY_CHOICES[`${event.id}.${choice.id}`];
  if (story) return story;
  for (const [pattern, audio] of CHOICE_WORDS) if (pattern.test(choice.id)) return audio;
  if (outcome.applications) return 'choice.work';
  if (event.categories[0] === 'academic' && (outcome.effects?.termScore ?? 0) > 0) return 'choice.write';
  return 'choice.none';
}

/** Re-reads what a choice did without touching the engine. Resolvers are pure. */
export function peekOutcome(before: GameState, choice: Choice): Outcome | null {
  try {
    const snapshot = structuredClone(before);
    const seed = isDailyEvent(before.currentEventId) && before.daily ? before.daily.rng : before.rng;
    return choice.resolve({ state: snapshot, rng: restoreRng(seed) });
  } catch {
    return null;
  }
}

export interface OutcomeSound {
  lead: SfxId | null;
  /** A build-up played just before the sting, such as a grade reveal. */
  reveal?: SfxId;
  sting: SfxId | null;
  voice: VoiceId | null;
  tone: VoiceTone;
}

function score(outcome: Outcome): number {
  const e = outcome.effects ?? {};
  let s = (e.happiness ?? 0) + (e.health ?? 0) * 1.2 - (e.stress ?? 0) * 0.7 + (e.energy ?? 0) * 0.3;
  s += (e.termScore ?? 0) * 2 + (e.social ?? 0) * 0.6 + (e.reputation ?? 0) + (e.skills ?? 0) + (e.network ?? 0);
  s += (e.money ?? 0) / 40 - (e.debt ?? 0) / 60;
  for (const r of outcome.rel ?? []) s += (r.affection ?? 0) * 0.6;
  s += (outcome.daily?.bond?.affection ?? 0) * 0.6;
  return s;
}

function toneOf(pronouns: PronounId | undefined, seed: number): VoiceTone {
  if (pronouns === 'she') return 'high';
  if (pronouns === 'he') return 'low';
  return seed % 2 ? 'high' : 'low';
}

export function outcomeSound(before: GameState, after: GameState, choice: Choice): OutcomeSound {
  const event = eventOf(before);
  const outcome = peekOutcome(before, choice);
  const npcId = outcome?.daily?.bond?.npc ?? outcome?.daily?.with ?? before.daily?.scene?.npc;
  const npc = npcId ? before.world?.npcs[npcId] : undefined;
  const rel = outcome?.rel?.[0];
  const tone = toneOf(npc?.pronouns ?? (rel ? before.cast[rel.who].pronouns : before.character.pronouns), before.seed);
  if (after.death) return { lead: null, sting: before.currentEventId === 'getting-home' ? 'accident' : 'dramatic', voice: null, tone };
  if (!event || !outcome) return { lead: null, sting: null, voice: null, tone };

  const lead = AUDIO_EVENTS[choiceEventFor(event, choice, outcome)];
  const e = outcome.effects ?? {};
  const value = score(outcome);
  const academic = event.categories.includes('academic');
  const bond = outcome.daily?.bond?.affection ?? rel?.affection ?? 0;
  const social = Boolean(outcome.daily?.bond || outcome.daily?.with || rel);
  const lucky = (before.weeksLived + before.seed + choice.id.length) % 3 === 0;
  const dating = event.categories.includes('dating');
  const done = (sting: SfxId | null, voice: VoiceId | null = null): OutcomeSound => ({ lead, sting, voice: dating ? null : voice, tone });

  if (event.id === 'intimacy') return { lead: null, sting: null, voice: null, tone };
  if (event.id === 'getting-home' && (outcome.hospitalizations || (e.health ?? 0) <= -8)) return done('accident');
  if (outcome.hospitalizations) return done('hospital');
  if (outcome.pregnant) return done('news', 'surprise');
  if (event.id === 'ceremony') return done('milestone');
  const chain = outcome.daily?.chain;
  if (chain?.end === 'declined') return done(null);
  if (chain?.end === 'rejected' || chain?.end === 'screened-out' || chain?.end === 'no-response') return done(event.id === 'daily-career-verdict' ? null : 'career-reject');
  if (chain?.end === 'officer') return done('award', 'excited');
  // The verdict has its own sound when it arrives.
  if (event.id === 'daily-career-interview' && chain?.to) return done(chain.to === 'interview' ? 'achievement' : null);
  if (event.id === 'scholarship' && (e.money ?? 0) + -(e.debt ?? 0) > 0) return done('award', 'excited');
  if (outcome.research) return done('discovery');
  if (outcome.offers || outcome.internship || outcome.flags?.earlyOfferEmployer) return done('job-offer', 'excited');
  if (outcome.job) return done('job-offer');
  if (outcome.friendship === 'restore') return done('reconcile');
  if (outcome.friendship === 'end' || outcome.stage === 'ex') return done('rift', 'disappointed');
  if (outcome.stage === 'dating' && before.stage === 'ex') return done('reconcile');
  if (outcome.stage === 'dating' || outcome.stage === 'serious') return done('bond');
  if (outcome.interviews || outcome.recommendations || outcome.research || outcome.projects || outcome.club || outcome.majorId) return done('achievement', lucky ? 'excited' : null);
  if (after.projects > before.projects || after.clubs.length > before.clubs.length || (!before.job && after.job)) return done('achievement');

  const grade = e.termScore ?? 0;
  if (event.id === 'daily-exam' || event.id === 'daily-tired-exam') {
    const good = grade > 0;
    const sting: SfxId = grade >= 0.6 ? 'cheer' : good ? 'grade-good' : grade <= -0.8 ? 'comic-fail' : 'grade-bad';
    return { ...done(sting, lucky && sting !== 'cheer' ? (good ? 'excited' : 'disappointed') : null), reveal: 'grade-reveal' };
  }
  if (event.id === 'daily-assignment' && choice.id === 'lastminute' && value < 0) return done('exhale');
  if (event.id === 'daily-exhausted' && choice.id === 'coffee') return done('exhale');
  if (event.id === 'daily-evening' && choice.id === 'explore' && (e.happiness ?? 0) >= 4) return done('discovery');
  if (academic && Math.abs(grade) >= 0.5) {
    if (grade < 0 && (choice.wild || outcome.tone === 'funny')) return done('comic-fail', 'hesitate');
    if (outcome.daily?.skip && grade < 0) return { ...done('grade-bad', 'disappointed'), reveal: 'grade-reveal' };
    // Routine studying gets a lighter touch than a real result.
    if (outcome.daily && Math.abs(grade) < 1.2) return done(grade > 0 ? 'positive' : 'negative');
    return done(grade > 0 ? 'grade-good' : 'grade-bad', Math.abs(grade) >= 2 && lucky ? (grade > 0 ? 'excited' : 'disappointed') : null);
  }
  if ((e.money ?? 0) >= 40) return done('money-gain');
  if ((e.money ?? 0) <= -150 || (e.debt ?? 0) >= 150) return done('big-spend', lucky ? 'disappointed' : null);
  if ((e.money ?? 0) <= -40 || (e.debt ?? 0) > 0) return done('money-loss');
  if (outcome.ghosts) return done('rejection');
  if (social && bond <= -3) return done(outcome.daily?.bond?.kind === 'argument' ? 'rift' : 'rejection');
  if (social && bond < 0) return done('awkward', lucky ? 'hesitate' : null);
  if (outcome.daily?.meet) return done('bond', lucky && lead !== 'laugh' ? 'laugh' : null);
  if (social && bond >= 3) return done(outcome.daily?.bond?.kind === 'favor' ? 'reconcile' : 'bond', lucky ? 'laugh' : null);
  if (choice.wild) return done(value >= 0 ? 'unexpected' : 'comic-fail', value >= 0 ? 'surprise' : 'hesitate');
  if (outcome.tone === 'funny' || outcome.tone === 'absurd') return done(value >= 0 ? 'positive' : 'comic-fail', lucky ? 'laugh' : null);
  if (outcome.tone === 'brutal' || (choice.serious && value < -4)) return done('dramatic');
  if (outcome.highlight && value >= 8 && enterEventFor(before) !== 'event.rare') return done('rare', 'surprise');
  if (value >= 1.5) return done('positive');
  if (value <= -1.5) return done('negative');
  return done(null);
}
