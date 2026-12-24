import type { Category } from './types';
import type { UiKey } from '../i18n';

/** Content-warning topics for an event, from its categories and id. */
export function warningTopics(eventId: string, categories: Category[]): UiKey[] {
  const topics = new Set<UiKey>();
  if (categories.includes('dating')) topics.add('warning.sex');
  if (categories.includes('risk')) topics.add('warning.drinking');
  if (eventId.includes('assault') || eventId.includes('fight') || categories.includes('health') && eventId.includes('medical')) topics.add('warning.violence');
  if (eventId.includes('pregnan') || eventId.includes('baby')) topics.add('warning.pregnancy');
  if (eventId === 'death' || eventId.includes('dying')) topics.add('warning.death');
  if (eventId.includes('conduct') || eventId.includes('underage') || eventId.includes('arrest')) topics.add('warning.legal');
  return [...topics];
}
