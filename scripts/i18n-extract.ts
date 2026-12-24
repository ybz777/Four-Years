/**
 * Builds the content catalog from every `t` call in src/game:
 *   src/i18n/catalog/en.json       id -> English source pattern (bundled; renders saved text)
 *   src/i18n/catalog/context.json  pattern -> where it is used and what each {n} holds (translators)
 * Run: npx vite-node scripts/i18n-extract.ts   (tests fail if the catalog is stale)
 */
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import ts from 'typescript';
import { idOf, keyOf } from '../src/i18n/text';

export interface Entry {
  key: string;
  file: string;
  args: string[];
}

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return walk(path);
    return /\.tsx?$/.test(name) ? [path] : [];
  });
}

export function extract(root = 'src/game'): Entry[] {
  const entries: Entry[] = [];
  for (const file of walk(root)) {
    const source = readFileSync(file, 'utf8');
    const sf = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true);
    const rel = relative('.', file).replace(/\\/g, '/');
    const visit = (node: ts.Node) => {
      if (ts.isTaggedTemplateExpression(node) && ts.isIdentifier(node.tag) && node.tag.text === 't') {
        const tpl = node.template;
        if (ts.isNoSubstitutionTemplateLiteral(tpl)) entries.push({ key: tpl.text, file: rel, args: [] });
        else {
          const strings = [tpl.head.text, ...tpl.templateSpans.map((s) => s.literal.text)];
          entries.push({ key: keyOf(strings), file: rel, args: tpl.templateSpans.map((s) => s.expression.getText(sf)) });
        }
      } else if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === 't') {
        const arg = node.arguments[0];
        if (arg && (ts.isStringLiteral(arg) || ts.isNoSubstitutionTemplateLiteral(arg))) entries.push({ key: arg.text, file: rel, args: [] });
      }
      ts.forEachChild(node, visit);
    };
    visit(sf);
  }
  return entries;
}

export function buildCatalog(entries: Entry[]) {
  const catalog: Record<string, string> = {};
  const context: Record<string, { files: string[]; args: string[] }> = {};
  for (const entry of entries) {
    const id = idOf(entry.key);
    if (catalog[id] !== undefined && catalog[id] !== entry.key) throw new Error(`hash collision: ${entry.key}`);
    catalog[id] = entry.key;
    const ctx = (context[entry.key] ??= { files: [], args: [] });
    if (!ctx.files.includes(entry.file)) ctx.files.push(entry.file);
    entry.args.forEach((arg, i) => {
      if (!ctx.args[i]) ctx.args[i] = arg;
      else if (!ctx.args[i].split(' | ').includes(arg)) ctx.args[i] += ` | ${arg}`;
    });
  }
  return { catalog, context };
}

if (process.argv.includes('--write')) {
  const { catalog, context } = buildCatalog(extract());
  writeFileSync('src/i18n/catalog/en.json', `${JSON.stringify(catalog, null, 1)}\n`);
  writeFileSync('src/i18n/catalog/context.json', `${JSON.stringify(context, null, 1)}\n`);
  console.log(`${Object.keys(catalog).length} patterns`);
}
