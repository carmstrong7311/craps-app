/**
 * On-device storage. Two stores: small key/value items (settings, wallet,
 * line-up) and saved sessions. The web build uses IndexedDB (via `idb`); the
 * iOS build swaps in Capacitor Preferences + Filesystem (platform/native.ts).
 * Nothing here ever leaves the device.
 */
import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { SavedSession } from '../history/record';

export interface AppStorage {
  getItem<T>(key: string): Promise<T | undefined>;
  setItem<T>(key: string, value: T): Promise<void>;
  /** Saved sessions, newest first. */
  listSessions(): Promise<SavedSession[]>;
  getSession(id: string): Promise<SavedSession | undefined>;
  putSession(s: SavedSession): Promise<void>;
  deleteSession(id: string): Promise<void>;
  clearSessions(): Promise<void>;
}

interface Schema extends DBSchema {
  kv: { key: string; value: unknown };
  sessions: { key: string; value: SavedSession; indexes: { startedAt: number } };
}

export const DB_NAME = 'craps-lab';

export function idbStorage(name = DB_NAME): AppStorage {
  let db: Promise<IDBPDatabase<Schema>> | null = null;
  const open = () =>
    (db ??= openDB<Schema>(name, 1, {
      upgrade(d) {
        d.createObjectStore('kv');
        d.createObjectStore('sessions', { keyPath: 'id' }).createIndex('startedAt', 'startedAt');
      },
    }));
  return {
    async getItem<T>(key: string) {
      return (await (await open()).get('kv', key)) as T | undefined;
    },
    async setItem(key, value) {
      await (await open()).put('kv', value, key);
    },
    async listSessions() {
      return (await (await open()).getAllFromIndex('sessions', 'startedAt')).reverse();
    },
    async getSession(id) {
      return (await open()).get('sessions', id);
    },
    async putSession(s) {
      await (await open()).put('sessions', s);
    },
    async deleteSession(id) {
      await (await open()).delete('sessions', id);
    },
    async clearSessions() {
      await (await open()).clear('sessions');
    },
  };
}

/** In-memory storage: tests, and browsers without IndexedDB (private modes). */
export function memoryStorage(): AppStorage {
  const kv = new Map<string, unknown>();
  const sessions = new Map<string, SavedSession>();
  const clone = <T>(v: T): T => (v === undefined ? v : structuredClone(v));
  return {
    getItem: async <T>(key: string) => clone(kv.get(key)) as T | undefined,
    setItem: async (key, value) => void kv.set(key, clone(value)),
    listSessions: async () => [...sessions.values()].sort((a, b) => b.startedAt - a.startedAt).map(clone),
    getSession: async (id) => clone(sessions.get(id)),
    putSession: async (s) => void sessions.set(s.id, clone(s)),
    deleteSession: async (id) => void sessions.delete(id),
    clearSessions: async () => sessions.clear(),
  };
}

let impl: AppStorage | null = null;

export function storage(): AppStorage {
  if (!impl) impl = typeof indexedDB !== 'undefined' ? idbStorage() : memoryStorage();
  return impl;
}
export const setStorage = (s: AppStorage) => {
  impl = s;
};
