import { SQLiteStorage } from 'expo-sqlite/kv-store';

/** Its own file, because clearing the diary must not sign the person out half way. */
const db = new SQLiteStorage('countable-account');

export const authStorage = {
  getItem: (key: string) => db.getItem(key),
  setItem: (key: string, value: string) => db.setItem(key, value),
  removeItem: async (key: string) => { await db.removeItem(key); },
};
