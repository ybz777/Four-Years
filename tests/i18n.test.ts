import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import enUi from '../src/i18n/locales/en/ui.json';
import enCatalog from '../src/i18n/catalog/en.json';
import { formatMessage, placeholders } from '../src/i18n/format';
import { detectLocale, formatMoney, LOCALES, registerBundle, setPlayerPronoun, tr, ui } from '../src/i18n';
import { CLOSE, en, idOf, isMarked, lower, OPEN, parse, remark, t, upperFirst } from '../src/i18n/text';
import { rollLife } from '../src/game/create';
import { startGame } from '../src/game/engine';
import { migrate } from '../src/game/save';
import { buildCatalog, extract } from '../scripts/i18n-extract';
import { checkTranslation } from '../scripts/i18n-kit';
import { corpus } from '../scripts/english-corpus';
import englishBaseline from './fixtures/english-corpus.json';

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
}

describe('Language-neutral engine text', () => {
  it('the bundled English catalog is up to date with the source (run i18n-extract --write)', () => {
    const { catalog } = buildCatalog(extract());
    expect(Object.keys(catalog).sort()).toEqual(Object.keys(enCatalog).sort());
  });

  it('renders exactly the English text the game produced before localization', () => {
    expect(corpus([300, 317])).toEqual(englishBaseline);
  });

  it('marks text with an id and arguments, and nests', () => {
    const inner = t`Saw ${'Mina'}.`;
    const outer = t`Week report: ${inner} ${3} days`;
    expect(isMarked(outer)).toBe(true);
    expect(outer.startsWith(OPEN)).toBe(true);
    expect(outer.endsWith(CLOSE)).toBe(true);
    expect(en(outer)).toBe('Week report: Saw Mina. 3 days');
    const [node] = parse(outer);
    expect(typeof node === 'object' && node.args.length).toBe(2);
    expect(en(`${t('Rest')}: ${t`${2} hours`}`)).toBe('Rest: 2 hours');
  });

  it('ids are stable hashes of the English pattern', () => {
    expect(idOf('Rest')).toBe(idOf('Rest'));
    expect(idOf('Rest')).not.toBe(idOf('Rest.'));
    expect(t('Rest')).toBe(`${OPEN}${idOf('Rest')}${CLOSE}`);
  });

  it('case transforms survive the markers', () => {
    expect(en(lower(t('Dining hall worker')))).toBe('dining hall worker');
    expect(en(upperFirst(t('an essay exam')))).toBe('An essay exam');
  });

  it('old saves: exact argument-free English becomes a reference again', () => {
    expect(remark('Midterms')).toBe(t('Midterms'));
    expect(remark('Some sentence that never existed.')).toBe('Some sentence that never existed.');
    expect(remark(t('Midterms'))).toBe(t('Midterms'));
  });

  it('a whole game state survives JSON and renders the same afterwards', () => {
    const state = startGame({ ...rollLife(5), pace: 'weekly' });
    const copy = migrate(JSON.parse(JSON.stringify(state)));
    if ('error' in copy) throw new Error(copy.error);
    expect(en(copy.state.time.label)).toBe(en(state.time.label));
    expect(JSON.stringify(state)).toBe(JSON.stringify(copy.state));
  });
});

describe('Translation runtime', () => {
  registerBundle('fr', {
    content: {
      'Rest': 'Repos',
      'Saw {0}.': 'Vu {0}.',
      '{0} applications. {1} silences you bothered to count.': '{0, plural, one {# candidature} other {# candidatures}}. {1} silences.',
      '{0} picks up {1} coat.': '{0} prend {1, select, her {son manteau à elle} his {son manteau} other {son manteau}}.',
      'You are tired.': '{you, select, she {Tu es fatiguée.} he {Tu es fatigué.} other {Tu es à bout.}}',
      'The bill is {0}.': 'La facture est de {0}.',
    },
    ui: { 'play.continue': 'Continuer' },
  });

  it('translates patterns and their nested arguments', () => {
    expect(tr(t`Saw ${t('Rest')}.`, 'fr')).toBe('Vu Repos.');
  });

  it('plural and select on raw values', () => {
    expect(tr(t`${1} applications. ${2} silences you bothered to count.`, 'fr')).toBe('1 candidature. 2 silences.');
    expect(tr(t`${12} applications. ${2} silences you bothered to count.`, 'fr')).toBe('12 candidatures. 2 silences.');
    expect(tr(t`${'Mina'} picks up ${'her'} coat.`, 'fr')).toBe('Mina prend son manteau à elle.');
  });

  it('{you} agrees with the player', () => {
    setPlayerPronoun('she');
    expect(tr(t('You are tired.'), 'fr')).toBe('Tu es fatiguée.');
    setPlayerPronoun('he');
    expect(tr(t('You are tired.'), 'fr')).toBe('Tu es fatigué.');
    setPlayerPronoun('they');
    expect(tr(t('You are tired.'), 'fr')).toBe('Tu es à bout.');
  });

  it('reformats money and decimals for the locale', () => {
    expect(tr(t`The bill is ${'$1,250'}.`, 'fr')).toBe(`La facture est de ${formatMoney(1250, 'fr')}.`);
    expect(formatMoney(1250, 'de')).toMatch(/1\.250/);
    expect(formatMoney(-40, 'en')).toBe('−$40');
  });

  it('falls back to English per string, never to an id', () => {
    const text = t`Nothing translated ${'here'}`;
    expect(tr(text, 'fr')).toBe('Nothing translated here');
    expect(tr(text, 'ja')).toBe('Nothing translated here');
    expect(ui('play.continue', {}, 'fr')).toBe('Continuer');
    expect(ui('play.journal', {}, 'fr')).toBe('Journal');
    for (const locale of LOCALES) expect(tr(t('Rest'), locale.code)).not.toContain(OPEN);
  });

  it('ICU subset: nested branches, exact plural matches, Russian categories', () => {
    const msg = '{n, plural, =0 {нет писем} one {# письмо} few {# письма} many {# писем} other {# письма}}';
    const at = (n: number) => formatMessage(msg, { n: { text: String(n), raw: String(n) } }, 'ru');
    expect([at(0), at(1), at(3), at(5), at(21)]).toEqual(['нет писем', '1 письмо', '3 письма', '5 писем', '21 письмо']);
    expect(placeholders('{0} and {1, select, she {{2}} other {x}}')).toEqual(['0', '1', '2']);
  });

  it('validates translator output', () => {
    expect(checkTranslation('Saw {0}.', 'Vu.')).toMatch(/missing/);
    expect(checkTranslation('Saw {0}.', 'Vu {0} {3}.')).toMatch(/unknown/);
    expect(checkTranslation('Saw {0}.', '{you, select, she {Vue {0}} other {Vu {0}}}.')).toBeNull();
  });

  it('picks the system language on first launch', () => {
    expect(detectLocale(['zh-TW'])).toBe('zh-CN');
    expect(detectLocale(['de-AT', 'en'])).toBe('de');
    expect(detectLocale(['pt-BR'])).toBe('en');
  });
});

describe('Interface strings', () => {
  const sources = walk('src').filter((file) => /\.(tsx?)$/.test(file)).map((file) => readFileSync(file, 'utf8'));

  it('every ui key used in the code exists in English', () => {
    const used = new Set<string>();
    for (const source of sources) for (const match of source.matchAll(/\bui\(\s*'([a-zA-Z0-9.]+)'/g)) used.add(match[1]!);
    const missingKeys = [...used].filter((key) => !(key in enUi));
    expect(missingKeys).toEqual([]);
  });

  it('every locale file only contains known keys with matching placeholders', () => {
    for (const locale of LOCALES) {
      if (locale.code === 'en') continue;
      let data: Record<string, string> = {};
      try {
        data = JSON.parse(readFileSync(`src/i18n/locales/${locale.code}/ui.json`, 'utf8')) as Record<string, string>;
      } catch {
        continue;
      }
      for (const [key, value] of Object.entries(data)) {
        expect(key in enUi, `${locale.code}: ${key}`).toBe(true);
        const want = placeholders((enUi as Record<string, string>)[key]!).filter((p) => p !== 'you');
        const got = placeholders(value).filter((p) => p !== 'you');
        expect(got.sort(), `${locale.code}: ${key}`).toEqual(want.sort());
      }
    }
  });

  it('every content translation has matching placeholders', () => {
    for (const locale of LOCALES) {
      if (locale.code === 'en') continue;
      let data: Record<string, string> = {};
      try {
        data = JSON.parse(readFileSync(`src/i18n/locales/${locale.code}/content.json`, 'utf8')) as Record<string, string>;
      } catch {
        continue;
      }
      const problems = Object.entries(data).map(([key, value]) => checkTranslation(key, value) && `${key}: ${checkTranslation(key, value)}`).filter(Boolean);
      expect(problems, locale.code).toEqual([]);
    }
  });

  it('components contain no hardcoded English text nodes', () => {
    const offenders: string[] = [];
    for (const file of walk('src/components')) {
      const source = readFileSync(file, 'utf8');
      for (const match of source.matchAll(/>\s*([A-Z][a-z]+(?: [a-z]+)*)\s*</g)) offenders.push(`${file}: ${match[1]}`);
      for (const match of source.matchAll(/(?:aria-label|title|placeholder)="([A-Za-z][^"]*)"/g)) offenders.push(`${file}: ${match[1]}`);
    }
    expect(offenders).toEqual([]);
  });
});
