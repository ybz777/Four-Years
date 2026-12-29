import { setSaveStorage, type SaveStorage } from './game/save';

export interface DesktopBridge {
  isDesktop: true;
  read(key: string): string | null;
  write(key: string, value: string): boolean;
  remove(key: string): void;
  quit(): void;
  savesPath(): string;
}

declare global {
  interface Window {
    fourYears?: DesktopBridge;
  }
}

export function desktop(): DesktopBridge | null {
  return typeof window !== 'undefined' && window.fourYears?.isDesktop ? window.fourYears : null;
}

const desktopStorage: SaveStorage = {
  getItem(key) {
    return desktop()?.read(key) ?? null;
  },
  setItem(key, value) {
    if (!desktop()?.write(key, value)) throw new Error('save write failed');
  },
  removeItem(key) {
    desktop()?.remove(key);
  },
};

/** Point saves and settings at the desktop file store before the app reads them. */
export function bootDesktop(): void {
  const bridge = desktop();
  if (!bridge) return;
  setSaveStorage(desktopStorage);
  // Copy browser saves into the file store once, without replacing a file that already exists.
  try {
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (!key?.startsWith('four-years-') || bridge.read(key) !== null) continue;
      const value = localStorage.getItem(key);
      if (value !== null) bridge.write(key, value);
    }
  } catch {
    // A packaged window may have an empty localStorage; file saves are the source of truth.
  }
}

export function readStored(key: string): string | null {
  const bridge = desktop();
  if (bridge) return bridge.read(key);
  try {
    return typeof localStorage === 'undefined' ? null : localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writeStored(key: string, value: string): void {
  const bridge = desktop();
  if (bridge) {
    bridge.write(key, value);
    return;
  }
  try {
    localStorage.setItem(key, value);
  } catch {
    // Storage may be unavailable; the session still keeps the value in memory.
  }
}

export function quitApp(): 'quit' | 'browser' {
  const bridge = desktop();
  if (bridge) {
    bridge.quit();
    return 'quit';
  }
  return 'browser';
}
