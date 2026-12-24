import type { Rng } from './rng';
import type { Housing, HousingQuirk } from './types';

import { t } from '../i18n/text';
interface Company {
  name: string;
  slogan: string;
  quirk: HousingQuirk;
  rent: number;
  buildings: string[];
}

export const COMPANIES: Company[] = [
  {
    name: t('CampusPrime Residential'),
    slogan: t('Premium College Living'),
    quirk: 'elevator',
    rent: 1180,
    buildings: [t('The Marlowe'), t('Quadline Flats')],
  },
  {
    name: t('Elevate Student Living'),
    slogan: t('Experience Elevated Student Living'),
    quirk: 'elevator',
    rent: 1260,
    buildings: [t('Elevate on Third'), t('The Lookout')],
  },
  {
    name: t('UrbanNest Communities'),
    slogan: t('Where Ambition Roosts'),
    quirk: 'fees',
    rent: 1095,
    buildings: [t('Nest House'), t('UrbanNest West')],
  },
  {
    name: t('Luxury Student Housing Group'),
    slogan: t('Because You Deserve Quartz'),
    quirk: 'pool',
    rent: 1410,
    buildings: [t('Quartz Commons'), t('The Amenity')],
  },
  {
    name: t('PrimeCampus Management'),
    slogan: t('A Higher Standard of Lease'),
    quirk: 'deposit',
    rent: 1040,
    buildings: [t('PrimeCampus Court'), t('Leasehold Hall')],
  },
];

const HALLS = [t('Larkspur Hall'), t('East Wren'), t('The Lowers'), t('Cinder House'), t('North Lamp')];

export function assignDorm(rng: Rng): Housing {
  return {
    kind: 'dorm',
    building: rng.pick(HALLS),
    company: null,
    slogan: null,
    quirk: 'laundry',
    rent: 0,
  };
}

export function assignApartment(rng: Rng): Housing {
  const company = rng.pick(COMPANIES);
  return {
    kind: 'apartment',
    building: rng.pick(company.buildings),
    company: company.name,
    slogan: company.slogan,
    quirk: company.quirk,
    rent: company.rent + rng.int(-50, 90),
  };
}

/**
 * Moving Out lease plans (final project). `housing.rent` is monthly; `economy.ts`
 * `applyWeeks` charges rent / 4 × (1 − rentHelp) per week, so these are $195 and
 * $290 per week before family rent help.
 */
export const PLAN_RENT = { shared: 780, solo: 1160 } as const;

/** Deposits charged when the Moving Out choice is made. */
export const PLAN_DEPOSIT = { shared: 500, solo: 700 } as const;

export function planRent(plan: unknown): number | null {
  if (plan === 'shared') return PLAN_RENT.shared;
  if (plan === 'solo') return PLAN_RENT.solo;
  return null;
}
