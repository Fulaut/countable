import Storage from 'expo-sqlite/kv-store';
import type { KeyValueStore } from './kv.types';

/** iOS and Android: SQLite. The browser version is kv.web.ts. */
export const kv: KeyValueStore = {
  get: (key) => Storage.getItem(key),
  set: (key, value) => Storage.setItem(key, value),
  getMany: async (keys) => new Map(await Storage.multiGet(keys)),
  keys: () => Storage.getAllKeys(),
  clear: async () => {
    await Storage.clear();
  },
};

export const storageIsTemporary = false;
