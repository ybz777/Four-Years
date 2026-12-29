import { migrate, SAVE_KEY, SAVE_VERSION, saveStorage, writeAtomic } from './save';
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

export function metaKey(slot: SlotId): string {
  return `four-years-slot-meta-${slot}`;
}

const ACTIVE_KEY = 'four-years-active-slot';

export interface SlotMeta {
  id: string;
  savedAt: number;
  version: number;
  kind: 'manual' | 'auto';
}

function store() {
  return saveStorage();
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
  recovered: boolean;
  meta: SlotMeta | null;
}

function readMeta(slot: SlotId): SlotMeta | null {
  const raw = store()?.getItem(metaKey(slot));
  if (!raw) return null;
  try {
    const data = JSON.parse(raw) as Partial<SlotMeta>;
    if (typeof data.savedAt !== 'number') return null;
    return {
      id: typeof data.id === 'string' ? data.id : `slot-${slot}`,
      savedAt: data.savedAt,
      version: typeof data.version === 'number' ? data.version : SAVE_VERSION,
      kind: data.kind === 'manual' ? 'manual' : 'auto',
    };
  } catch {
    return null;
  }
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

let saveClock = 0;

function writeMeta(slot: SlotId, state: GameState, kind: SlotMeta['kind']): void {
  const previous = readMeta(slot);
  saveClock = Math.max(Date.now(), saveClock + 1);
  const meta: SlotMeta = {
    id: previous?.id ?? `slot-${slot}-${state.seed}`,
    savedAt: saveClock,
    version: state.version,
    kind,
  };
  writeAtomic(metaKey(slot), JSON.stringify(meta));
}

export function listSlots(): SlotSummary[] {
  return SLOT_IDS.map((slot) => {
    const main = read(slotKey(slot));
    if (main.state) return { slot, state: main.state, damaged: false, recovered: false, meta: readMeta(slot) };
    if (!main.damaged) return { slot, state: null, damaged: false, recovered: false, meta: null };
    const backup = read(autosaveKey(slot));
    return { slot, state: backup.state, damaged: !backup.state, recovered: Boolean(backup.state), meta: readMeta(slot) };
  });
}

/** Writes the slot and keeps the previous contents as that slot's autosave. */
export function writeSlot(slot: SlotId, state: GameState, kind: SlotMeta['kind'] = 'auto'): boolean {
  const s = store();
  if (!s) return false;
  const key = slotKey(slot);
  const payload = JSON.stringify(state);
  const previous = s.getItem(key);
  if (previous && previous !== payload) s.setItem(autosaveKey(slot), previous);
  const ok = writeAtomic(key, payload);
  if (ok) writeMeta(slot, state, kind);
  return ok;
}

export function loadSlot(slot: SlotId): { state: GameState | null; recovered: boolean; damaged: boolean } {
  const main = read(slotKey(slot));
  if (main.state) return { state: main.state, recovered: false, damaged: false };
  if (!main.damaged) return { state: null, recovered: false, damaged: false };
  const backup = read(autosaveKey(slot));
  if (backup.state) {
    writeAtomic(slotKey(slot), JSON.stringify(backup.state));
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
  s.removeItem(metaKey(slot));
}

/** The most recently saved valid life, for Continue. */
export function latestValidSave(): { slot: SlotId; state: GameState; savedAt: number } | null {
  let best: { slot: SlotId; state: GameState; savedAt: number } | null = null;
  for (const summary of listSlots()) {
    const loaded = summary.state ? { state: summary.state, recovered: summary.recovered } : loadSlot(summary.slot);
    if (!loaded.state) continue;
    const savedAt = summary.meta?.savedAt ?? 0;
    if (!best || savedAt > best.savedAt || (savedAt === best.savedAt && summary.slot === activeSlot())) {
      best = { slot: summary.slot, state: loaded.state, savedAt };
    }
  }
  return best;
}
