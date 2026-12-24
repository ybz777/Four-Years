/**
 * Translation workflow.
 *   npx vite-node scripts/i18n-kit.ts chunks [maxChars]   write i18n-work/chunks/NN.json (untranslated content, with context)
 *   npx vite-node scripts/i18n-kit.ts merge               validate i18n-work/out/<locale>/*.json and merge into locales
 * A chunk lists `{ key, files, args }`; a translator returns `{ "<key>": "<translation>" }`.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { placeholders } from '../src/i18n/format';

export const TARGETS = ['zh-CN', 'es', 'de', 'ru', 'fr', 'ja'] as const;

type Context = Record<string, { files: string[]; args: string[] }>;

const read = <T>(path: string, fallback: T): T => (existsSync(path) ? (JSON.parse(readFileSync(path, 'utf8')) as T) : fallback);

export function contentPath(locale: string) {
  return `src/i18n/locales/${locale}/content.json`;
}

/** Problems with one translation: placeholders must match the source (extra `{you}` allowed). */
export function checkTranslation(source: string, translation: string): string | null {
  if (typeof translation !== 'string' || !translation.trim()) return 'empty';
  let names: string[];
  try {
    names = placeholders(translation);
  } catch {
    return 'unparseable';
  }
  const want = placeholders(source);
  const missingArgs = want.filter((name) => !names.includes(name));
  const extra = names.filter((name) => !want.includes(name) && name !== 'you');
  if (missingArgs.length) return `missing ${missingArgs.map((n) => `{${n}}`).join(' ')}`;
  if (extra.length) return `unknown ${extra.map((n) => `{${n}}`).join(' ')}`;
  const open = (translation.match(/\{/g) ?? []).length;
  const close = (translation.match(/\}/g) ?? []).length;
  if (open !== close) return 'unbalanced braces';
  return null;
}

function chunks(maxChars: number) {
  const context = read<Context>('src/i18n/catalog/context.json', {});
  const translatedEverywhere = (key: string) => TARGETS.every((locale) => read<Record<string, string>>(contentPath(locale), {})[key]);
  const keys = Object.keys(context).filter((key) => !translatedEverywhere(key));
  keys.sort((a, b) => (context[a]!.files[0]! < context[b]!.files[0]! ? -1 : context[a]!.files[0]! > context[b]!.files[0]! ? 1 : 0));
  const out: { key: string; files: string[]; args?: string[] }[][] = [[]];
  let size = 0;
  for (const key of keys) {
    if (size > maxChars) {
      out.push([]);
      size = 0;
    }
    const ctx = context[key]!;
    out[out.length - 1]!.push(ctx.args.length ? { key, files: ctx.files, args: ctx.args } : { key, files: ctx.files });
    size += key.length;
  }
  mkdirSync('i18n-work/chunks', { recursive: true });
  out.forEach((chunk, i) => writeFileSync(join('i18n-work/chunks', `${String(i + 1).padStart(2, '0')}.json`), `${JSON.stringify(chunk, null, 1)}\n`));
  console.log(`${keys.length} keys in ${out.length} chunks`);
}

function merge() {
  const context = read<Context>('src/i18n/catalog/context.json', {});
  for (const locale of TARGETS) {
    const dir = join('i18n-work/out', locale);
    if (!existsSync(dir)) continue;
    const content = read<Record<string, string>>(contentPath(locale), {});
    let added = 0;
    const problems: string[] = [];
    for (const name of readdirSync(dir).filter((n) => n.endsWith('.json')).sort()) {
      let data: Record<string, string>;
      try {
        data = JSON.parse(readFileSync(join(dir, name), 'utf8')) as Record<string, string>;
      } catch (error) {
        problems.push(`${name}: invalid JSON (${(error as Error).message})`);
        continue;
      }
      for (const [key, value] of Object.entries(data)) {
        if (!context[key]) {
          problems.push(`${name}: unknown key ${JSON.stringify(key.slice(0, 60))}`);
          continue;
        }
        const problem = checkTranslation(key, value);
        if (problem) {
          problems.push(`${name}: ${problem} in ${JSON.stringify(key.slice(0, 60))}`);
          continue;
        }
        if (content[key] !== value) added += 1;
        content[key] = value;
      }
    }
    const sorted = Object.fromEntries(Object.keys(content).filter((k) => context[k]).sort().map((k) => [k, content[k]!]));
    mkdirSync(`src/i18n/locales/${locale}`, { recursive: true });
    writeFileSync(contentPath(locale), `${JSON.stringify(sorted, null, 1)}\n`);
    const total = Object.keys(context).length;
    console.log(`${locale}: +${added}, ${Object.keys(sorted).length}/${total}${problems.length ? `, ${problems.length} problems` : ''}`);
    for (const problem of problems.slice(0, 30)) console.log(`   ${problem}`);
  }
}

/** Validates one translator output file against its chunk without touching the locale files. */
function check(file: string, chunkFile?: string) {
  const context = read<Context>('src/i18n/catalog/context.json', {});
  let data: Record<string, string>;
  try {
    data = JSON.parse(readFileSync(file, 'utf8')) as Record<string, string>;
  } catch (error) {
    console.log(`INVALID JSON: ${(error as Error).message}`);
    return;
  }
  const problems: string[] = [];
  for (const [key, value] of Object.entries(data)) {
    if (!context[key]) problems.push(`unknown key (must be copied exactly): ${JSON.stringify(key.slice(0, 80))}`);
    else {
      const problem = checkTranslation(key, value);
      if (problem) problems.push(`${problem}: ${JSON.stringify(key.slice(0, 80))}`);
    }
  }
  if (chunkFile) {
    const chunk = read<{ key: string }[]>(chunkFile, []);
    for (const { key } of chunk) if (!(key in data)) problems.push(`not translated: ${JSON.stringify(key.slice(0, 80))}`);
  }
  console.log(problems.length ? problems.join('\n') : `OK (${Object.keys(data).length} entries)`);
}

const [command, arg, arg2] = process.argv.slice(2).filter((a) => !a.endsWith('i18n-kit.ts'));
if (command === 'chunks') chunks(Number(arg ?? 14000));
if (command === 'merge') merge();
if (command === 'check' && arg) check(arg, arg2);
