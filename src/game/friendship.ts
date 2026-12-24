import { firstName } from './names';
import type { GameState } from './types';

import { t } from '../i18n/text';
/** Affection at or below which an active friendship ends automatically. */
export const AUTO_END_AFFECTION = -40;

/** Reconciliation requires affection strictly above this value. */
export const RECONCILE_MIN_AFFECTION = -30;

/** Beats that must pass after a friendship ends before Reconciliation can appear. */
export const RECONCILE_DELAY_BEATS = 3;

export function friendActive(state: GameState): boolean {
  return state.cast.friend.status === 'active';
}

/**
 * The single place a friendship ends, whether by choice or automatically.
 * Always records the beat so the reconciliation delay can be measured.
 */
export function endFriendship(state: GameState): void {
  const friend = state.cast.friend;
  if (friend.status === 'ended') return;
  friend.status = 'ended';
  state.flags.friendEndedBeat = state.beatIndex;
}

/** Only the Reconciliation event calls this. */
export function restoreFriendship(state: GameState): void {
  const friend = state.cast.friend;
  friend.status = 'active';
  friend.affection = 10;
  friend.trust = 0;
}

/** A `disabled` reason for choices that need the friend; null when the friend is available. */
export function friendUnavailable(state: GameState): string | null {
  if (friendActive(state)) return null;
  return t`You and ${firstName(state.cast.friend.name)} are not speaking anymore.`;
}
