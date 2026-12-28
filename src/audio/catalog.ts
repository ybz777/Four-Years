/** Every audio file the game ships, under /audio/. Sources and licenses are in AUDIO_CREDITS.md. */

export type MusicMood = 'title' | 'everyday' | 'study' | 'social' | 'party' | 'warm' | 'emotional' | 'milestone' | 'summer' | 'winter';

export interface Track {
  id: string;
  /** Seamless loops repeat in place; other tracks hand over to the next one near their end. */
  loop?: boolean;
}

export const MUSIC: Record<MusicMood, Track[]> = {
  title: [{ id: 'beginning' }, { id: 'horizon' }],
  everyday: [{ id: 'balance' }, { id: 'sunflower-field' }, { id: 'grass-underfoot' }, { id: 'poor-but-happy' }],
  study: [{ id: 'laundry-on-the-wire' }, { id: 'keeping-cool' }, { id: 'two-hour-delay' }, { id: 'another-august' }],
  social: [{ id: 'make-funk' }, { id: 'bouncing' }, { id: 'mocha-frapp' }, { id: 'urban-theme', loop: true }],
  party: [{ id: 'happy-dance' }, { id: 'funky-house' }, { id: 'city-loop' }],
  warm: [{ id: 'ladada-guitar' }, { id: 'just-you-and-me' }, { id: 'all-into-harmony' }],
  emotional: [{ id: 'sadness', loop: true }, { id: 'dreaming-of-you' }, { id: 'yesterday' }, { id: 'old-friends' }],
  milestone: [{ id: 'end-of-the-trip' }, { id: 'victory' }, { id: 'emotional-orchestra' }],
  summer: [{ id: 'blue-skies' }, { id: 'windows-down' }, { id: 'down-the-river' }],
  winter: [{ id: 'wintery-loop', loop: true }, { id: 'snowfall', loop: true }, { id: 'first-snow' }],
};

export const AMBIENCE = ['classroom', 'library', 'dorm', 'rain', 'campus', 'wind', 'night', 'party', 'cafeteria', 'cafe', 'crowd', 'street', 'office', 'clinic'] as const;
export type AmbienceId = (typeof AMBIENCE)[number];

export const VOICES = ['surprise', 'laugh', 'hesitate', 'excited', 'disappointed'] as const;
export type VoiceId = (typeof VOICES)[number];
export type VoiceTone = 'high' | 'low';

/**
 * Sound effects. `lane` groups sounds that should not overlap; a higher `priority` sound
 * replaces a lower one in the same lane.
 */
export type Lane = 'ui' | 'foley' | 'sting' | 'phone';
export interface SfxDef {
  lane: Lane;
  priority: number;
  gain?: number;
  variants?: number;
}

export const SFX = {
  click: { lane: 'ui', priority: 1, gain: 0.6, variants: 2 },
  choice: { lane: 'ui', priority: 2, gain: 0.8 },
  'menu-open': { lane: 'ui', priority: 2, gain: 0.7 },
  'menu-close': { lane: 'ui', priority: 2, gain: 0.7 },
  notify: { lane: 'phone', priority: 2, gain: 0.8 },
  'message-in': { lane: 'phone', priority: 3, gain: 0.8 },
  'message-out': { lane: 'phone', priority: 3, gain: 0.7 },
  call: { lane: 'phone', priority: 4, gain: 0.7 },
  'call-out': { lane: 'phone', priority: 4, gain: 0.7 },
  achievement: { lane: 'sting', priority: 5 },

  typing: { lane: 'foley', priority: 2, gain: 0.8 },
  'typing-fast': { lane: 'foley', priority: 2, gain: 0.8 },
  writing: { lane: 'foley', priority: 2, gain: 0.8 },
  paper: { lane: 'foley', priority: 2, gain: 0.8, variants: 2 },
  'book-open': { lane: 'foley', priority: 2, gain: 0.8 },
  exam: { lane: 'foley', priority: 3, gain: 0.8 },
  'grade-reveal': { lane: 'sting', priority: 3 },
  'grade-good': { lane: 'sting', priority: 4 },
  'grade-bad': { lane: 'sting', priority: 4 },
  absence: { lane: 'foley', priority: 2, gain: 0.8 },

  laugh: { lane: 'foley', priority: 2, gain: 0.6 },
  door: { lane: 'foley', priority: 2, gain: 0.8 },
  footsteps: { lane: 'foley', priority: 2, gain: 0.8 },
  glass: { lane: 'foley', priority: 2, gain: 0.7 },
  'party-in': { lane: 'foley', priority: 3, gain: 0.8 },

  bond: { lane: 'sting', priority: 3 },
  awkward: { lane: 'sting', priority: 3 },
  rejection: { lane: 'sting', priority: 3 },
  rift: { lane: 'sting', priority: 4 },
  reconcile: { lane: 'sting', priority: 4 },

  news: { lane: 'sting', priority: 4 },
  graduation: { lane: 'sting', priority: 6 },
  'job-offer': { lane: 'sting', priority: 5 },
  'money-loss': { lane: 'sting', priority: 3 },
  'money-gain': { lane: 'sting', priority: 3 },
  accident: { lane: 'sting', priority: 6 },
  hospital: { lane: 'sting', priority: 4, gain: 0.8 },
  milestone: { lane: 'sting', priority: 6 },

  positive: { lane: 'sting', priority: 2, variants: 2 },
  negative: { lane: 'sting', priority: 2, variants: 2 },
  unexpected: { lane: 'sting', priority: 3 },
  dramatic: { lane: 'sting', priority: 4 },
  'comic-fail': { lane: 'sting', priority: 3 },
  rare: { lane: 'sting', priority: 4 },

  'study-rush': { lane: 'foley', priority: 2, gain: 0.8 },
  handshake: { lane: 'foley', priority: 2, gain: 0.8 },
  exhale: { lane: 'sting', priority: 3, gain: 0.8 },
  cheer: { lane: 'sting', priority: 5, gain: 0.85 },
  award: { lane: 'sting', priority: 5 },
  invite: { lane: 'phone', priority: 3, gain: 0.8 },
  'interview-invite': { lane: 'phone', priority: 3, gain: 0.8 },
  'career-reject': { lane: 'sting', priority: 4 },
  'big-spend': { lane: 'sting', priority: 4 },
  discovery: { lane: 'sting', priority: 4 },
  applause: { lane: 'foley', priority: 6, gain: 0.85 },
  'ending-cue': { lane: 'sting', priority: 6 },
} satisfies Record<string, SfxDef>;

export type SfxId = keyof typeof SFX;

export const audioUrl = (path: string) => `${import.meta.env.BASE_URL}audio/${path}.ogg`;
export const musicUrl = (id: string) => audioUrl(`music/${id}`);
export const ambienceUrl = (id: AmbienceId) => audioUrl(`ambience/${id}`);
export const voiceUrl = (id: VoiceId, tone: VoiceTone) => audioUrl(`voice/${id}-${tone}`);
export function sfxUrl(id: SfxId, variant = 0): string {
  const def: SfxDef = SFX[id];
  return audioUrl(`sfx/${def.variants ? `${id}-${(variant % def.variants) + 1}` : id}`);
}

/** Every file in the catalog, for build checks. */
export function allAudioUrls(): string[] {
  return [
    ...Object.values(MUSIC).flat().map((track) => musicUrl(track.id)),
    ...AMBIENCE.map(ambienceUrl),
    ...VOICES.flatMap((id) => [voiceUrl(id, 'high'), voiceUrl(id, 'low')]),
    ...(Object.keys(SFX) as SfxId[]).flatMap((id) => Array.from({ length: (SFX[id] as SfxDef).variants ?? 1 }, (_, i) => sfxUrl(id, i))),
  ];
}
