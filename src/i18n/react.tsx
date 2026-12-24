import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { getSettings, subscribeSettings, TEXT_SCALE, type Settings } from '../settings';
import { formatMoney, formatNumber, loadLocale, setActiveLocale, tr, ui, type Locale, type UiKey, type UiVars } from '.';

export interface I18n {
  locale: Locale;
  settings: Settings;
  /** Engine text (marked or plain) in the active language. */
  tr: (text: string | null | undefined) => string;
  /** Interface string by key. */
  ui: (key: UiKey, vars?: UiVars) => string;
  money: (amount: number) => string;
  num: (value: number, digits?: number) => string;
}

const Context = createContext<I18n | null>(null);

function applyDocument(settings: Settings, locale: Locale) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.lang = locale;
  root.style.setProperty('--text-scale', String(TEXT_SCALE[settings.textSize]));
  root.classList.toggle('reduce-motion', settings.reduceMotion);
}

/**
 * Holds the active language. Switching loads that language's files, then re-renders the whole
 * tree; nothing in game state changes, so no restart is needed.
 */
export function I18nProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState(getSettings);
  const [locale, setLocale] = useState<Locale>('en');

  useEffect(() => subscribeSettings(setSettings), []);

  useEffect(() => {
    let cancelled = false;
    void loadLocale(settings.locale).then(() => {
      if (cancelled) return;
      setActiveLocale(settings.locale);
      setLocale(settings.locale);
    });
    return () => {
      cancelled = true;
    };
  }, [settings.locale]);

  useEffect(() => applyDocument(settings, locale), [settings, locale]);

  const value = useMemo<I18n>(
    () => ({
      locale,
      settings,
      tr: (text) => tr(text, locale),
      ui: (key, vars) => ui(key, vars, locale),
      money: (amount) => formatMoney(amount, locale),
      num: (n, digits) => formatNumber(n, locale, digits),
    }),
    [locale, settings],
  );
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useI18n(): I18n {
  const value = useContext(Context);
  if (!value) throw new Error('useI18n outside I18nProvider');
  return value;
}
