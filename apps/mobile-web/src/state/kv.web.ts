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

const database: KeyValueStore = {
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

/** For browsers that refuse storage outright, such as some private windows and embedded pages. */
function memory(): KeyValueStore {
  const data = new Map<string, string>();
  return {
    get: async (key) => data.get(key) ?? null,
    set: async (key, value) => void data.set(key, value),
    getMany: async (keys) => new Map(keys.map((k) => [k, data.get(k) ?? null])),
    keys: async () => [...data.keys()],
    clear: async () => data.clear(),
  };
}

export let storageIsTemporary = false;

let choosing: Promise<KeyValueStore> | undefined;
/** Only a refusal falls back to memory. Any other failure is reported, so saved data is never hidden. */
function store(): Promise<KeyValueStore> {
  choosing ??= (async () => {
    try {
      await open();
      return database;
    } catch (error) {
      const refused = typeof indexedDB === 'undefined' || (error as DOMException | null)?.name === 'SecurityError';
      if (!refused) { choosing = undefined; throw error; }
      storageIsTemporary = true;
      return memory();
    }
  })();
  return choosing;
}

export const kv: KeyValueStore = {
  get: async (key) => (await store()).get(key),
  set: async (key, value) => (await store()).set(key, value),
  getMany: async (keys) => (await store()).getMany(keys),
  keys: async () => (await store()).keys(),
  clear: async () => (await store()).clear(),
};
