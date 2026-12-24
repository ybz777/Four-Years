import enUi from './locales/en/ui.json';
import { formatMessage, type Arg } from './format';
import { LOWER, OPEN, UPPER_FIRST, en, parse, patternFor, upperFirst, type Node } from './text';

export const LOCALES = [
  { code: 'en', name: 'English', intl: 'en-US' },
  { code: 'zh-CN', name: '简体中文', intl: 'zh-CN' },
  { code: 'es', name: 'Español', intl: 'es-ES' },
  { code: 'de', name: 'Deutsch', intl: 'de-DE' },
  { code: 'ru', name: 'Русский', intl: 'ru-RU' },
  { code: 'fr', name: 'Français', intl: 'fr-FR' },
  { code: 'ja', name: '日本語', intl: 'ja-JP' },
] as const;

export type Locale = (typeof LOCALES)[number]['code'];
export type UiKey = keyof typeof enUi;

export interface Bundle {
  /** English source pattern -> translation (ICU-lite). */
  content: Record<string, string>;
  /** UI key -> translation (ICU-lite with named placeholders). */
  ui: Partial<Record<string, string>>;
}

export function isLocale(value: unknown): value is Locale {
  return LOCALES.some((locale) => locale.code === value);
}

/** Best match for the system language, for first launch. */
export function detectLocale(languages: readonly string[]): Locale {
  for (const lang of languages) {
    const lower = lang.toLowerCase();
    if (lower.startsWith('zh')) return 'zh-CN';
    const match = LOCALES.find((locale) => lower.split('-')[0] === locale.code);
    if (match) return match.code;
  }
  return 'en';
}

const bundles = new Map<Locale, Bundle>([['en', { content: {}, ui: enUi }]]);
const loaders = import.meta.glob<{ default: Record<string, string> }>('./locales/*/*.json');

export function registerBundle(locale: Locale, bundle: Bundle): void {
  bundles.set(locale, bundle);
  rendered.clear();
}

export async function loadLocale(locale: Locale): Promise<Bundle> {
  const ready = bundles.get(locale);
  if (ready) return ready;
  const content = loaders[`./locales/${locale}/content.json`];
  const ui = loaders[`./locales/${locale}/ui.json`];
  const [c, u] = await Promise.all([content ? content() : { default: {} }, ui ? ui() : { default: {} }]);
  const bundle = { content: c.default, ui: u.default };
  registerBundle(locale, bundle);
  return bundle;
}

let active: Locale = 'en';
export function activeLocale(): Locale {
  return active;
}
export function setActiveLocale(locale: Locale): void {
  active = locale;
}

/**
 * The player's pronoun id (she/he/they), exposed to every translation as the implicit `{you}`
 * argument so gendered languages can agree with the player (`{you, select, she {…} other {…}}`).
 */
let player = 'they';
export function setPlayerPronoun(id: string): void {
  if (id === player) return;
  player = id;
  rendered.clear();
}

/** Patterns that were rendered without a translation (QA / dev overlay). */
export const missing = new Map<Locale, Set<string>>();
function noteMissing(locale: Locale, key: string) {
  let set = missing.get(locale);
  if (!set) missing.set(locale, (set = new Set()));
  set.add(key);
}

function intlOf(locale: Locale): string {
  return LOCALES.find((l) => l.code === locale)?.intl ?? 'en-US';
}

const MONEY = /^(−|-)?\$([\d,]+(?:\.\d+)?)$/;
const DECIMAL = /^-?\d+\.\d+$/;
const INTEGER = /^-?\d{4,}$/;

export function formatMoney(amount: number, locale: Locale = active): string {
  const body = new Intl.NumberFormat(intlOf(locale), { style: 'currency', currency: 'USD', maximumFractionDigits: 0, minimumFractionDigits: 0 }).format(Math.abs(Math.round(amount)));
  return amount < 0 ? `−${body}` : body;
}

export function formatNumber(value: number, locale: Locale = active, digits?: number): string {
  return new Intl.NumberFormat(intlOf(locale), digits === undefined ? undefined : { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(value);
}

/** Numbers and dollar amounts interpolated by the engine are reformatted for the locale. */
function localizePlain(text: string, locale: Locale): string {
  if (locale === 'en') return text;
  const money = MONEY.exec(text);
  if (money) {
    const amount = Number(money[2]!.replace(/,/g, ''));
    return formatMoney(money[1] ? -amount : amount, locale);
  }
  if (DECIMAL.test(text)) return formatNumber(Number(text), locale, text.split('.')[1]!.length);
  if (INTEGER.test(text)) return formatNumber(Number(text), locale);
  return text;
}

const CASELESS = new Set<Locale>(['de', 'ja', 'zh-CN']);

function renderNodes(nodes: Node[], locale: Locale, bundle: Bundle): string {
  let out = '';
  for (const node of nodes) {
    if (typeof node === 'string') {
      out += bundle.content[node] ?? node;
      continue;
    }
    if (node.id === LOWER) {
      const inner = renderNodes(node.args[0] ?? [], locale, bundle);
      out += locale === 'en' ? inner.toLowerCase() : CASELESS.has(locale) ? inner : inner.charAt(0).toLowerCase() + inner.slice(1);
      continue;
    }
    if (node.id === UPPER_FIRST) {
      out += upperFirst(renderNodes(node.args[0] ?? [], locale, bundle));
      continue;
    }
    const pattern = patternFor(node.id);
    if (pattern === undefined) continue;
    const args: Record<string, Arg> = { you: { text: '', raw: player } };
    node.args.forEach((arg, i) => {
      const plainArg = arg.length === 1 && typeof arg[0] === 'string' ? arg[0] : null;
      args[i] = {
        text: plainArg !== null ? localizePlain(plainArg, locale) : renderNodes(arg, locale, bundle),
        raw: plainArg ?? renderNodes(arg, 'en', bundles.get('en')!),
      };
    });
    const translated = locale === 'en' ? undefined : bundle.content[pattern];
    if (translated === undefined && locale !== 'en') noteMissing(locale, pattern);
    out += formatMessage(translated ?? pattern, args, locale);
  }
  return out;
}

const rendered = new Map<string, string>();

/** Renders engine text (marked or plain) in a locale, falling back to English per pattern. */
export function tr(text: string | null | undefined, locale: Locale = active): string {
  if (!text) return '';
  if (locale === 'en') return en(text);
  const bundle = bundles.get(locale);
  if (!bundle) return en(text);
  if (!text.includes(OPEN)) return bundle.content[text] ?? text;
  const cacheKey = `${locale}\u0000${player}\u0000${text}`;
  const hit = rendered.get(cacheKey);
  if (hit !== undefined) return hit;
  const out = renderNodes(parse(text), locale, bundle);
  if (rendered.size > 4000) rendered.clear();
  rendered.set(cacheKey, out);
  return out;
}

export type UiVars = Record<string, string | number>;

/** UI string by key, with named placeholders; never returns a raw key. */
export function ui(key: UiKey, vars: UiVars = {}, locale: Locale = active): string {
  const bundle = bundles.get(locale);
  const message = bundle?.ui[key] ?? (enUi as Record<string, string>)[key] ?? '';
  const args: Record<string, Arg> = { you: { text: '', raw: player } };
  for (const [name, value] of Object.entries(vars)) {
    const raw = String(value);
    args[name] = { raw, text: typeof value === 'number' ? formatNumber(value, locale) : tr(raw, locale) };
  }
  return formatMessage(message, args, locale);
}
