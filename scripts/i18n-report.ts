/**
 * Writes docs/LOCALIZATION_REPORT.md: coverage, missing keys, placeholder problems, and
 * translations that are still identical to the English source.
 * Run: npx vite-node scripts/i18n-report.ts
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { checkTranslation, TARGETS } from './i18n-kit';

const catalog = JSON.parse(readFileSync('src/i18n/catalog/en.json', 'utf8')) as Record<string, string>;
const patterns = Object.values(catalog);
const enUi = JSON.parse(readFileSync('src/i18n/locales/en/ui.json', 'utf8')) as Record<string, string>;

function readJson(path: string): Record<string, string> {
  return existsSync(path) ? (JSON.parse(readFileSync(path, 'utf8')) as Record<string, string>) : {};
}

const lines = [
  '# Localization report',
  '',
  `English content patterns: ${patterns.length}. English UI keys: ${Object.keys(enUi).length}.`,
  '',
  '| Language | Content done | Content missing | Content problems | UI done | UI missing | UI problems | Same as English |',
  '| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |',
];

const details: string[] = [];

for (const locale of TARGETS) {
  const content = readJson(`src/i18n/locales/${locale}/content.json`);
  const ui = readJson(`src/i18n/locales/${locale}/ui.json`);
  const missingContent = patterns.filter((pattern) => !content[pattern]);
  const contentProblems = patterns.filter((pattern) => content[pattern] && checkTranslation(pattern, content[pattern]!));
  const missingUi = Object.keys(enUi).filter((key) => !ui[key]);
  const uiProblems = Object.keys(enUi).filter((key) => ui[key] && checkTranslation(enUi[key]!, ui[key]!));
  const same = patterns.filter((pattern) => content[pattern] === pattern).length
    + Object.keys(enUi).filter((key) => ui[key] === enUi[key]).length;
  lines.push(`| ${locale} | ${patterns.length - missingContent.length} | ${missingContent.length} | ${contentProblems.length} | ${Object.keys(enUi).length - missingUi.length} | ${missingUi.length} | ${uiProblems.length} | ${same} |`);
  details.push(`## ${locale}`, '');
  if (missingContent.length) details.push(`Missing content (${missingContent.length}):`, '', ...missingContent.slice(0, 40).map((item) => `- ${item}`), '');
  if (contentProblems.length) details.push(`Content placeholder problems:`, '', ...contentProblems.slice(0, 40).map((item) => `- ${item}: ${checkTranslation(item, content[item]!)}`), '');
  if (missingUi.length) details.push(`Missing UI: ${missingUi.join(', ')}`, '');
  if (uiProblems.length) details.push(`UI placeholder problems: ${uiProblems.join(', ')}`, '');
  if (!missingContent.length && !contentProblems.length && !missingUi.length && !uiProblems.length) details.push('Complete. No placeholder problems.', '');
}

writeFileSync('docs/LOCALIZATION_REPORT.md', `${lines.join('\n')}\n\n${details.join('\n')}\n`);
console.log(lines.join('\n'));
