import { detectLocale, isLocale, type Locale } from './i18n';

/** Player preferences, stored apart from saves so they apply to every life. */
export interface Settings {
  locale: Locale;
  textSize: 'small' | 'normal' | 'large' | 'huge';
  reduceMotion: boolean;
  contentWarnings: boolean;
  confirmDestructive: boolean;
  notifications: 'all' | 'important' | 'off';
  tutorialSeen: boolean;
}

export const SETTINGS_KEY = 'four-years-settings';
export const TEXT_SCALE: Record<Settings['textSize'], number> = { small: 0.9, normal: 1, large: 1.15, huge: 1.3 };

function defaults(): Settings {
  const languages = typeof navigator === 'undefined' ? [] : navigator.languages ?? [navigator.language];
  const reduce = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  return {
    locale: detectLocale(languages),
    textSize: 'normal',
    reduceMotion: reduce,
    contentWarnings: false,
    confirmDestructive: true,
    notifications: 'all',
    tutorialSeen: false,
  };
}

export function parseSettings(raw: string | null): Settings {
  const base = defaults();
  if (!raw) return base;
  try {
    const data = JSON.parse(raw) as Partial<Settings>;
    return {
      locale: isLocale(data.locale) ? data.locale : base.locale,
      textSize: data.textSize && data.textSize in TEXT_SCALE ? data.textSize : base.textSize,
      reduceMotion: typeof data.reduceMotion === 'boolean' ? data.reduceMotion : base.reduceMotion,
      contentWarnings: typeof data.contentWarnings === 'boolean' ? data.contentWarnings : base.contentWarnings,
      confirmDestructive: typeof data.confirmDestructive === 'boolean' ? data.confirmDestructive : base.confirmDestructive,
      notifications: data.notifications === 'important' || data.notifications === 'off' ? data.notifications : 'all',
      tutorialSeen: Boolean(data.tutorialSeen),
    };
  } catch {
    return base;
  }
}

let current: Settings | null = null;
const listeners = new Set<(settings: Settings) => void>();

export function getSettings(): Settings {
  if (!current) {
    let raw: string | null = null;
    try {
      raw = typeof localStorage === 'undefined' ? null : localStorage.getItem(SETTINGS_KEY);
    } catch {
      raw = null;
    }
    current = parseSettings(raw);
  }
  return current;
}

export function updateSettings(patch: Partial<Settings>): Settings {
  current = { ...getSettings(), ...patch };
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(current));
  } catch {
    // Unavailable storage: the change still applies for this session.
  }
  listeners.forEach((listener) => listener(current!));
  return current;
}

export function subscribeSettings(listener: (settings: Settings) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
