// The one door to the browser's localStorage for a single value. It can throw (private mode, storage
// full, storage blocked); a choice that can't be kept lasts until the page is left, and a value that
// can't be read is as if there were none. scripts/storage-door.test.mjs keeps the other files out of
// localStorage, so none of them writes its own try/catch for it, or its own copy of a key.

/** The "download the engine without asking" choice: the app and the engine test page (/bench/) share it. */
export const MOBILE_DATA_KEY = "java-arena-mobile-data";

export function readStored(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writeStored(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Storage full or blocked: the value holds until the page is left.
  }
}

export function removeStored(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    // Blocked: nothing was kept to remove.
  }
}
