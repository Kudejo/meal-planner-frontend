import { useSyncExternalStore } from 'react';

const KEY = 'shared-table.token';
const LAST_HOUSEHOLD = 'shared-table.last-household';

/** Why the last session ended. It decides what the login page says and where it leads. */
export type EndReason = 'logout' | 'expired';

// Storage can throw when the browser blocks it. The session then lasts until the tab closes.
const storage = {
  get(key: string): string | null {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  set(key: string, value: string | null): void {
    try {
      if (value === null) localStorage.removeItem(key);
      else localStorage.setItem(key, value);
    } catch {
      // Keep going with the in-memory value.
    }
  },
};

let token = storage.get(KEY);
let endReason: EndReason | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((listener) => listener());

export const session = {
  getToken: () => token,
  getEndReason: () => endReason,
  start(next: string): void {
    token = next;
    endReason = null;
    storage.set(KEY, next);
    emit();
  },
  end(reason: EndReason): void {
    token = null;
    endReason = reason;
    storage.set(KEY, null);
    emit();
  },
  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
};

// Follow logins and logouts in other tabs.
window.addEventListener('storage', (event) => {
  if (event.key !== KEY && event.key !== null) return;
  const next = storage.get(KEY);
  if (next === token) return;
  endReason = next ? null : 'logout';
  token = next;
  emit();
});

export const useToken = () => useSyncExternalStore(session.subscribe, session.getToken);

export const lastHousehold = {
  get: () => storage.get(LAST_HOUSEHOLD),
  set: (id: string) => storage.set(LAST_HOUSEHOLD, id),
  forget: (id: string) => {
    if (storage.get(LAST_HOUSEHOLD) === id) storage.set(LAST_HOUSEHOLD, null);
  },
};
