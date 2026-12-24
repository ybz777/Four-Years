import type { LocationId, Season, Term, Weather } from './types';
import type { Rng } from './rng';

import { t } from '../i18n/text';
export const LOCATION_NAMES: Record<LocationId, string> = {
  quad: t('The Quad'),
  dorm: t('Dorm room'),
  library: t('Library'),
  lecture: t('Lecture hall'),
  dining: t('Dining hall'),
  store: t('Campus store'),
  apartment: t('Apartment'),
  career: t('Career fair'),
  party: t('A house near campus'),
  street: t('College street'),
  cafe: t('Corner cafe'),
  graduation: t('Graduation lawn'),
  clinic: t('Campus clinic'),
  office: t('Office hours'),
  bus: t('The bus stop'),
};

export function seasonFor(term: Term, week: number): Season {
  if (term === 'fall') return week >= 14 ? 'winter' : 'fall';
  if (term === 'spring') return week <= 5 ? 'winter' : 'spring';
  return 'summer';
}

export function ambientWeather(season: Season, location: LocationId, rng: Rng): Weather {
  if (location === 'party' || location === 'street') return 'night';
  if (season === 'winter') return rng.pick<Weather>(['snow', 'overcast', 'clear', 'night']);
  if (season === 'fall') return rng.pick<Weather>(['golden', 'clear', 'rain', 'overcast']);
  if (season === 'spring') return rng.pick<Weather>(['rain', 'clear', 'golden', 'overcast']);
  return rng.pick<Weather>(['golden', 'clear', 'clear', 'rain']);
}
