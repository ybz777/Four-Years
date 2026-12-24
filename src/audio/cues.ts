import type { Category } from '../game/types';

/**
 * Audio for Four Years (final project rewrite).
 *
 * Music: one continuous, original ambient soundtrack generated with the Web Audio API — a slow
 * four-chord progression (Fmaj7, Em7, Dm7, Cmaj7) played as soft pads, a quiet bass, and a sparse
 * "felt piano" arpeggio. No audio files and no dependencies. Scenes only nudge its mood (filter
 * brightness and how often the arpeggio plays), so it never restarts between events.
 *
 * Effects: short choice clicks, as before. Music and effects share one master volume and mute,
 * stored in localStorage under `four-years-audio`.
 */

export interface AudioSettings {
  volume: number;
  muted: boolean;
  /** Music and effects levels relative to the master volume. */
  music: number;
  sfx: number;
}

export type Mood = 'calm' | 'bright' | 'tense' | 'quiet';

const SETTINGS_KEY = 'four-years-audio';
const DEFAULTS: AudioSettings = { volume: 0.5, muted: false, music: 1, sfx: 1 };
const unit = (value: unknown, fallback: number) => (typeof value === 'number' ? Math.min(1, Math.max(0, value)) : fallback);

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let musicBus: GainNode | null = null;
let musicFilter: BiquadFilterNode | null = null;
let sfxBus: GainNode | null = null;
let schedulerTimer = 0;
let nextBeatTime = 0;
let beat = 0;
let playing = false;
let mood: Mood = 'calm';
let settings: AudioSettings = readSettings();
const listeners = new Set<(settings: AudioSettings) => void>();

function readSettings(): AudioSettings {
  try {
    const raw = typeof localStorage === 'undefined' ? null : localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULTS };
    const parsed = JSON.parse(raw) as Partial<AudioSettings>;
    return {
      volume: unit(parsed.volume, DEFAULTS.volume),
      muted: Boolean(parsed.muted),
      music: unit(parsed.music, DEFAULTS.music),
      sfx: unit(parsed.sfx, DEFAULTS.sfx),
    };
  } catch {
    return { ...DEFAULTS };
  }
}

export function getAudioSettings(): AudioSettings {
  return settings;
}

export function setAudioSettings(next: Partial<AudioSettings>): void {
  settings = {
    ...settings,
    ...next,
    volume: unit(next.volume, settings.volume),
    music: unit(next.music, settings.music),
    sfx: unit(next.sfx, settings.sfx),
  };
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Storage may be unavailable (private mode); the setting still applies for this session.
  }
  applyVolume();
  listeners.forEach((listener) => listener(settings));
}

export function subscribeAudio(listener: (settings: AudioSettings) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function effectiveVolume(): number {
  return settings.muted ? 0 : settings.volume;
}

function applyVolume(): void {
  if (!ctx || !master) return;
  master.gain.setTargetAtTime(effectiveVolume(), ctx.currentTime, 0.08);
  sfxBus?.gain.setTargetAtTime(0.55 * settings.sfx, ctx.currentTime, 0.08);
  if (playing && musicBus) musicBus.gain.setTargetAtTime(MOODS[mood].level * settings.music, ctx.currentTime, 0.3);
}

function audio(): AudioContext {
  if (!ctx) {
    ctx = new AudioContext();
    master = ctx.createGain();
    master.gain.value = effectiveVolume();
    master.connect(ctx.destination);
    musicFilter = ctx.createBiquadFilter();
    musicFilter.type = 'lowpass';
    musicFilter.frequency.value = 1500;
    musicFilter.Q.value = 0.4;
    musicBus = ctx.createGain();
    musicBus.gain.value = 0;
    musicBus.connect(musicFilter).connect(master);
    sfxBus = ctx.createGain();
    sfxBus.gain.value = 0.55 * settings.sfx;
    sfxBus.connect(master);
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

/** Call from a user gesture (browsers block audio until then). Starts the soundtrack. */
export function unlockAudio(): void {
  audio();
  startSoundtrack();
}

// ---- Soundtrack ----

const BPM = 66;
const BEAT = 60 / BPM;
const BEATS_PER_CHORD = 8;
// Fmaj7, Em7, Dm7, Cmaj7 (MIDI notes): warm, slightly nostalgic, never resolving too hard.
const CHORDS = [
  [53, 57, 60, 64],
  [52, 55, 59, 62],
  [50, 53, 57, 60],
  [48, 52, 55, 59],
];
const midi = (note: number) => 440 * 2 ** ((note - 69) / 12);

const MOODS: Record<Mood, { cutoff: number; level: number; arp: number }> = {
  calm: { cutoff: 1500, level: 0.16, arp: 0.55 },
  bright: { cutoff: 2300, level: 0.18, arp: 0.75 },
  tense: { cutoff: 800, level: 0.12, arp: 0.25 },
  quiet: { cutoff: 650, level: 0.08, arp: 0.1 },
};

function voice(time: number, freq: number, dur: number, type: OscillatorType, peak: number, attack: number, dest: AudioNode): void {
  const ac = ctx!;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, time);
  gain.gain.setValueAtTime(0.0001, time);
  gain.gain.linearRampToValueAtTime(peak, time + attack);
  gain.gain.setTargetAtTime(0.0001, time + Math.max(attack, dur - 0.6), 0.5);
  osc.connect(gain).connect(dest);
  osc.start(time);
  osc.stop(time + dur + 2.5);
}

/** A deterministic, gently varying arpeggio pattern (no Math.random, so it is reproducible). */
function arpHits(step: number): boolean {
  return ((step * 7 + 3) % 11) < 6;
}

function scheduleBeat(time: number, index: number): void {
  const bus = musicBus!;
  const chord = CHORDS[Math.floor(index / BEATS_PER_CHORD) % CHORDS.length]!;
  const within = index % BEATS_PER_CHORD;
  if (within === 0) {
    const length = BEAT * BEATS_PER_CHORD;
    for (const [i, note] of chord.entries()) {
      voice(time, midi(note), length, 'sine', 0.05, 1.6, bus);
      voice(time, midi(note) * 1.004, length, 'triangle', 0.018 + i * 0.002, 2.2, bus);
    }
    voice(time, midi(chord[0]! - 12), length, 'sine', 0.06, 0.8, bus);
  }
  // Two eighth-notes per beat; play a chord tone an octave up on a sparse pattern.
  for (const half of [0, 1]) {
    const step = index * 2 + half;
    if (arpHits(step) && ((step * 13) % 100) / 100 < MOODS[mood].arp) {
      const note = chord[(step * 3) % chord.length]! + 12;
      voice(time + half * (BEAT / 2), midi(note), 1.4, 'triangle', 0.035, 0.012, bus);
    }
  }
}

function scheduler(): void {
  if (!ctx || !playing) return;
  while (nextBeatTime < ctx.currentTime + 1.2) {
    scheduleBeat(nextBeatTime, beat);
    nextBeatTime += BEAT;
    beat += 1;
  }
}

export function startSoundtrack(): void {
  const ac = audio();
  if (playing) return;
  playing = true;
  beat = 0;
  nextBeatTime = ac.currentTime + 0.1;
  musicBus!.gain.cancelScheduledValues(ac.currentTime);
  musicBus!.gain.setTargetAtTime(MOODS[mood].level * settings.music, ac.currentTime, 1.2);
  scheduler();
  schedulerTimer = window.setInterval(scheduler, 250);
}

export function stopSoundtrack(): void {
  if (!ctx || !playing) return;
  playing = false;
  window.clearInterval(schedulerTimer);
  musicBus!.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.8);
}

/** For diagnostics and tests: whether the soundtrack is running, and in which mood. */
export function soundtrackStatus(): { context: AudioContextState | 'none'; playing: boolean; mood: Mood; beat: number } {
  return { context: ctx?.state ?? 'none', playing, mood, beat };
}

export function setMood(next: Mood): void {
  mood = next;
  if (!ctx || !musicFilter || !musicBus) return;
  musicFilter.frequency.setTargetAtTime(MOODS[next].cutoff, ctx.currentTime, 1.5);
  if (playing) musicBus.gain.setTargetAtTime(MOODS[next].level * settings.music, ctx.currentTime, 1.5);
}

/** Maps an event to a soundtrack mood. Replaces the old per-category sound loops. */
export function moodFor(eventId: string, categories: Category[]): Mood {
  if (eventId === 'death') return 'quiet';
  if (eventId === 'ceremony' || eventId === 'ending') return 'bright';
  if (categories.includes('risk') || categories.includes('health')) return 'tense';
  if (categories.includes('warm') || categories.includes('dating')) return 'bright';
  return 'calm';
}

/** Kept for existing callers: sets the mood instead of starting a separate loop. */
export function playScene(eventId: string, categories: Category[]): void {
  setMood(moodFor(eventId, categories));
}

/** Kept for existing callers. The soundtrack continues between scenes, so this is a no-op. */
export function stopScene(): void {}

// ---- Effects ----

function tone(time: number, freq: number, dur: number, type: OscillatorType, vol: number, slide?: number): void {
  const ac = ctx!;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, time);
  if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(40, slide), time + dur);
  gain.gain.setValueAtTime(0.0001, time);
  gain.gain.exponentialRampToValueAtTime(vol, time + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);
  osc.connect(gain).connect(sfxBus!);
  osc.start(time);
  osc.stop(time + dur + 0.02);
}

/** Existing intimacy choice cue, unchanged in sound; now routed through the effects volume. */
function ohYeah(time: number, vol: number): void {
  const ac = ctx!;
  const osc = ac.createOscillator();
  const filter = ac.createBiquadFilter();
  const gain = ac.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(174, time);
  osc.frequency.exponentialRampToValueAtTime(220, time + 0.16);
  osc.frequency.exponentialRampToValueAtTime(349, time + 0.42);
  osc.frequency.exponentialRampToValueAtTime(262, time + 0.78);
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(640, time);
  filter.frequency.linearRampToValueAtTime(1500, time + 0.4);
  filter.Q.value = 5;
  gain.gain.setValueAtTime(0.0001, time);
  gain.gain.exponentialRampToValueAtTime(vol, time + 0.08);
  gain.gain.exponentialRampToValueAtTime(vol * 0.7, time + 0.45);
  gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.9);
  osc.connect(filter).connect(gain).connect(sfxBus!);
  osc.start(time);
  osc.stop(time + 0.95);
  tone(time + 0.34, 523, 0.28, 'sine', vol * 0.35);
}

function hash(text: string): number {
  let n = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    n ^= text.charCodeAt(i);
    n = Math.imul(n, 16777619);
  }
  return n >>> 0;
}

export function playChoice(input: {
  eventId: string;
  choiceId: string;
  wild?: boolean;
  serious?: boolean;
  fatal?: boolean;
}): void {
  const ac = audio();
  const time = ac.currentTime + 0.01;
  const pitch = 480 + (hash(input.choiceId) % 7) * 40;
  tone(time, pitch, 0.07, 'triangle', 0.06);
  if (input.fatal || input.eventId === 'death') {
    stopSoundtrack();
    tone(time + 0.05, 196, 0.9, 'sine', 0.07);
    tone(time + 0.2, 146, 1.1, 'sine', 0.06);
    return;
  }
  if (input.eventId === 'intimacy' && (input.choiceId === 'protected' || input.choiceId === 'unprotected')) {
    ohYeah(time + 0.04, 0.11);
    return;
  }
  if (input.choiceId === 'drive') {
    tone(time + 0.05, 90, 0.35, 'sawtooth', 0.05, 55);
    return;
  }
  if (input.wild) {
    tone(time + 0.04, 420, 0.28, 'sine', 0.06, 880);
    return;
  }
  if (input.serious) {
    tone(time + 0.04, 220, 0.32, 'sine', 0.05);
    return;
  }
  tone(time + 0.04, 523, 0.16, 'triangle', 0.045);
  tone(time + 0.1, 659, 0.18, 'sine', 0.035);
}
