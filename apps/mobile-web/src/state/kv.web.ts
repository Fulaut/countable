import type { KeyValueStore } from './kv.types';

/** IndexedDB, because localStorage's 5 MB would fill up with about a year of diary. */
const STORE = 'kv';

let opening: Promise<IDBDatabase> | undefined;
function open(): Promise<IDBDatabase> {
  opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('countable', 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  }).catch((error) => {
    opening = undefined;
    throw error;
  });
  return opening;
}

async function run<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => () => T): Promise<T> {
  const db = await open();
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const result = work(tx.objectStore(STORE));
    tx.oncomplete = () => resolve(result());
    tx.onerror = tx.onabort = () => reject(tx.error);
  });
}

export const kv: KeyValueStore = {
  get: (key) => run('readonly', (s) => { const r = s.get(key); return () => (r.result as string | undefined) ?? null; }),
  set: (key, value) => run('readwrite', (s) => { s.put(value, key); return () => undefined; }),
  getMany: (keys) =>
    run('readonly', (s) => {
      const requests = keys.map((k) => [k, s.get(k)] as const);
      return () => new Map(requests.map(([k, r]) => [k, (r.result as string | undefined) ?? null]));
    }),
  keys: () => run('readonly', (s) => { const r = s.getAllKeys(); return () => r.result.map(String); }),
  clear: () => run('readwrite', (s) => { s.clear(); return () => undefined; }),
};
