/**
 * One-shot migration: wraps player-facing string literals and templates in the engine with the
 * `t` tag from src/i18n/text.ts. Kept for reference and for wrapping newly added modules:
 *   npx vite-node scripts/i18n-codemod.ts src/game/some-file.ts [--dry]
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import ts from 'typescript';

const SKIP_KEYS = new Set([
  'id', 'location', 'weather', 'image', 'tone', 'who', 'archetype', 'stage', 'kind', 'path', 'op', 'ref',
  'look', 'focus', 'term', 'market', 'categories', 'pronouns', 'majorId', 'backgroundId', 'housingPlan',
  'pregnancyPath', 'origin', 'status', 'activity', 'with', 'slot', 'icon', 'trait', 'cue', 'key',
]);
// Callees whose string arguments are identifiers or patterns, not prose.
const SKIP_CALLS = new Set([
  'includes', 'has', 'get', 'delete', 'startsWith', 'endsWith', 'indexOf', 'split', 'join', 'replace', 'test',
  'getEvent', 'who', 'hasTrait', 'majorById', 'backgroundById', 'traitById', 'Error', 'RegExp', 'require',
  'cue', 'play', 'querySelector', 'flag', 'seenEvent', 'pronouns', 'padStart', 'toLocaleString',
]);
const SKIP_FUNCS = new Set(['pronouns', 'dollars', 'gpaText', 'idOf', 'keyOf']);

export function isProse(text: string): boolean {
  if (!/[A-Za-z]/.test(text)) return false;
  if (/^[#/.]/.test(text) || /^https?:/.test(text)) return false;
  return /\s/.test(text.trim()) || /^[A-Z]/.test(text.trim());
}

function calleeName(call: ts.CallExpression | ts.NewExpression): string {
  const expr = call.expression;
  if (ts.isIdentifier(expr)) return expr.text;
  if (ts.isPropertyAccessExpression(expr)) return expr.name.text;
  return '';
}

function inSkippedFunction(node: ts.Node): boolean {
  for (let p: ts.Node | undefined = node.parent; p; p = p.parent) {
    if ((ts.isFunctionDeclaration(p) || ts.isMethodDeclaration(p)) && p.name && SKIP_FUNCS.has(p.name.getText())) return true;
  }
  return false;
}

function skipContext(node: ts.Node): boolean {
  let child: ts.Node = node;
  let parent = node.parent;
  // Allow wrapping through parentheses / `as` / ternaries / `??` / `||`.
  while (
    parent &&
    (ts.isParenthesizedExpression(parent) || ts.isAsExpression(parent) || ts.isConditionalExpression(parent) ||
      (ts.isBinaryExpression(parent) && [ts.SyntaxKind.QuestionQuestionToken, ts.SyntaxKind.BarBarToken].includes(parent.operatorToken.kind)))
  ) {
    if (ts.isConditionalExpression(parent) && parent.condition === child) return true;
    child = parent;
    parent = parent.parent;
  }
  if (!parent) return true;
  if (ts.isImportDeclaration(parent) || ts.isExportDeclaration(parent) || ts.isLiteralTypeNode(parent) || ts.isExternalModuleReference(parent)) return true;
  if (ts.isTaggedTemplateExpression(parent)) return true;
  if (ts.isElementAccessExpression(parent)) return true;
  if (ts.isCaseClause(parent)) return true;
  if (ts.isBinaryExpression(parent)) {
    const op = parent.operatorToken.kind;
    if ([ts.SyntaxKind.EqualsEqualsEqualsToken, ts.SyntaxKind.ExclamationEqualsEqualsToken, ts.SyntaxKind.EqualsEqualsToken,
      ts.SyntaxKind.ExclamationEqualsToken, ts.SyntaxKind.InKeyword].includes(op)) return true;
  }
  if (ts.isPropertyAssignment(parent)) {
    if (parent.name === child) return true;
    const name = parent.name.getText().replace(/['"]/g, '');
    if (SKIP_KEYS.has(name)) return true;
  }
  if ((ts.isCallExpression(parent) || ts.isNewExpression(parent)) && parent.expression !== child) {
    if (SKIP_CALLS.has(calleeName(parent))) return true;
  }
  if (ts.isThrowStatement(parent)) return true;
  if (inSkippedFunction(node)) return true;
  return false;
}

function templateStatic(node: ts.TemplateExpression | ts.NoSubstitutionTemplateLiteral): string {
  if (ts.isNoSubstitutionTemplateLiteral(node)) return node.text;
  return [node.head.text, ...node.templateSpans.map((s) => s.literal.text)].join(' ');
}

export function codemod(file: string, dry = false): string[] {
  const source = readFileSync(file, 'utf8');
  const sf = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const inserts: { at: number; text: string }[] = [];
  const wrapped: string[] = [];
  const visit = (node: ts.Node) => {
    if (ts.isStringLiteral(node) && isProse(node.text) && !skipContext(node)) {
      inserts.push({ at: node.getStart(sf), text: 't(' }, { at: node.getEnd(), text: ')' });
      wrapped.push(node.text);
    } else if ((ts.isTemplateExpression(node) || ts.isNoSubstitutionTemplateLiteral(node)) && isProse(templateStatic(node)) && !skipContext(node)) {
      inserts.push({ at: node.getStart(sf), text: 't' });
      wrapped.push(node.getText(sf).slice(0, 80));
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  if (!inserts.length || dry) return wrapped;
  let out = source;
  for (const { at, text } of inserts.sort((a, b) => b.at - a.at)) out = out.slice(0, at) + text + out.slice(at);
  let spec = relative(dirname(file), resolve('src/i18n/text')).replace(/\\/g, '/');
  if (!spec.startsWith('.')) spec = `./${spec}`;
  const imports = [...out.matchAll(/^import[^;]+;\s*$/gm)];
  const at = imports.length ? imports[imports.length - 1]!.index! + imports[imports.length - 1]![0].length : 0;
  out = `${out.slice(0, at)}${at ? '\n' : ''}import { t } from '${spec}';${at ? '' : '\n'}${out.slice(at)}`;
  writeFileSync(file, out);
  return wrapped;
}

if (process.argv[2]) {
  const dry = process.argv.includes('--dry');
  for (const file of process.argv.slice(2).filter((a) => !a.startsWith('--'))) {
    const wrapped = codemod(file, dry);
    console.log(`${file}: ${wrapped.length}`);
    if (dry) for (const w of wrapped) console.log('   ', JSON.stringify(w));
  }
}
