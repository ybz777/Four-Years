export type Bus = 'music' | 'sfx' | 'ambience' | 'voice';
export const BUSES: Bus[] = ['music', 'sfx', 'ambience', 'voice'];

export interface AudioSettings {
  volume: number;
  muted: boolean;
  /** Category levels relative to the master volume. */
  music: number;
  sfx: number;
  ambience: number;
  voice: number;
  /** Categories the player has muted individually. */
  mute: Record<Bus, boolean>;
}

export const AUDIO_SETTINGS_KEY = 'four-years-audio';

export const AUDIO_DEFAULTS: AudioSettings = {
  volume: 0.7,
  muted: false,
  music: 0.8,
  sfx: 0.9,
  ambience: 0.8,
  voice: 0.8,
  mute: { music: false, sfx: false, ambience: false, voice: false },
};

const unit = (value: unknown, fallback: number) =>
  typeof value === 'number' && Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : fallback;

export function parseAudioSettings(raw: string | null): AudioSettings {
  let data: Partial<AudioSettings> = {};
  try {
    data = raw ? (JSON.parse(raw) as Partial<AudioSettings>) ?? {} : {};
  } catch {
    data = {};
  }
  const mute = (data.mute ?? {}) as Partial<Record<Bus, boolean>>;
  return {
    volume: unit(data.volume, AUDIO_DEFAULTS.volume),
    muted: Boolean(data.muted),
    music: unit(data.music, AUDIO_DEFAULTS.music),
    sfx: unit(data.sfx, AUDIO_DEFAULTS.sfx),
    ambience: unit(data.ambience, AUDIO_DEFAULTS.ambience),
    voice: unit(data.voice, AUDIO_DEFAULTS.voice),
    mute: { music: Boolean(mute.music), sfx: Boolean(mute.sfx), ambience: Boolean(mute.ambience), voice: Boolean(mute.voice) },
  };
}

function read(): AudioSettings {
  try {
    return parseAudioSettings(typeof localStorage === 'undefined' ? null : localStorage.getItem(AUDIO_SETTINGS_KEY));
  } catch {
    return parseAudioSettings(null);
  }
}

let settings = read();
const listeners = new Set<(settings: AudioSettings) => void>();

export function getAudioSettings(): AudioSettings {
  return settings;
}

export function setAudioSettings(next: Partial<AudioSettings>): void {
  settings = parseAudioSettings(JSON.stringify({ ...settings, ...next, mute: { ...settings.mute, ...next.mute } }));
  try {
    localStorage.setItem(AUDIO_SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Storage may be unavailable (private mode); the setting still applies for this session.
  }
  listeners.forEach((listener) => listener(settings));
}

export function subscribeAudio(listener: (settings: AudioSettings) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
