import { migrate, SAVE_KEY, type SaveStorage } from './save';
import type { GameState } from './types';

/** Three manual slots plus the autosave. Slot 1 keeps the original key so old saves still load. */
export const SLOT_IDS = [1, 2, 3] as const;
export type SlotId = (typeof SLOT_IDS)[number];

export function slotKey(slot: SlotId): string {
  return slot === 1 ? SAVE_KEY : `four-years-save-slot-${slot}`;
}

export function autosaveKey(slot: SlotId): string {
  return `four-years-autosave-${slot}`;
}

const ACTIVE_KEY = 'four-years-active-slot';

function store(): SaveStorage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

let active: SlotId = 1;

export function activeSlot(): SlotId {
  const raw = store()?.getItem(ACTIVE_KEY);
  const n = Number(raw);
  if (n === 1 || n === 2 || n === 3) active = n;
  return active;
}

export function setActiveSlot(slot: SlotId): void {
  active = slot;
  store()?.setItem(ACTIVE_KEY, String(slot));
}

export interface SlotSummary {
  slot: SlotId;
  state: GameState | null;
  damaged: boolean;
}

function read(key: string): { state: GameState | null; damaged: boolean } {
  const raw = store()?.getItem(key);
  if (!raw) return { state: null, damaged: false };
  try {
    const result = migrate(JSON.parse(raw));
    if ('error' in result) return { state: null, damaged: true };
    return { state: result.state, damaged: false };
  } catch {
    return { state: null, damaged: true };
  }
}

export function listSlots(): SlotSummary[] {
  return SLOT_IDS.map((slot) => {
    const main = read(slotKey(slot));
    if (main.state || !main.damaged) return { slot, ...main };
    const backup = read(autosaveKey(slot));
    return { slot, state: backup.state, damaged: !backup.state };
  });
}

/** Writes the slot and keeps the previous contents as that slot's autosave. */
export function writeSlot(slot: SlotId, state: GameState): void {
  const s = store();
  if (!s) return;
  const key = slotKey(slot);
  const previous = s.getItem(key);
  if (previous) s.setItem(autosaveKey(slot), previous);
  s.setItem(key, JSON.stringify(state));
}

export function loadSlot(slot: SlotId): { state: GameState | null; recovered: boolean; damaged: boolean } {
  const main = read(slotKey(slot));
  if (main.state) return { state: main.state, recovered: false, damaged: false };
  if (!main.damaged) return { state: null, recovered: false, damaged: false };
  const backup = read(autosaveKey(slot));
  if (backup.state) {
    store()?.setItem(slotKey(slot), JSON.stringify(backup.state));
    return { state: backup.state, recovered: true, damaged: false };
  }
  const raw = store()?.getItem(slotKey(slot));
  if (raw) store()?.setItem(`four-years-save-backup-${slot}`, raw);
  return { state: null, recovered: false, damaged: true };
}

export function deleteSlot(slot: SlotId): void {
  const s = store();
  if (!s) return;
  s.removeItem(slotKey(slot));
  s.removeItem(autosaveKey(slot));
}
