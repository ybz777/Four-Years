import type { PronounId } from './types';

import { t } from '../i18n/text';
export function dollars(n: number): string {
  const rounded = Math.round(Math.abs(n));
  const body = `$${rounded.toLocaleString('en-US')}`;
  return n < 0 ? `−${body}` : body;
}

export function gpaText(gpa: number | null): string {
  if (gpa === null || Number.isNaN(gpa)) return '—';
  return gpa.toFixed(2);
}

export interface PronounSet {
  sub: string;
  obj: string;
  pos: string;
  cap: string;
}

export function pronouns(id: PronounId): PronounSet {
  if (id === 'she') return { sub: 'she', obj: 'her', pos: 'her', cap: 'She' };
  if (id === 'he') return { sub: 'he', obj: 'him', pos: 'his', cap: 'He' };
  return { sub: 'they', obj: 'them', pos: 'their', cap: 'They' };
}

export function yearName(year: number): string {
  return ['', t('Freshman'), t('Sophomore'), t('Junior'), t('Senior')][year] ?? t('College');
}

export function termLabel(term: string): string {
  if (term === 'fall') return t('Fall');
  if (term === 'spring') return t('Spring');
  if (term === 'summer') return t('Summer');
  return t('Winter');
}
