import type { KeyValueStore } from '../state/kv.types';
import { mergeRecord } from './merge';

/** The signed-in person's records on the server. */
export interface RemoteRecords {
  versions(): Promise<Map<string, number>>;
  read(keys: string[]): Promise<{ key: string; value: string; version: number }[]>;
  /** Writes version `seen + 1`, but only over version `seen` (0: only when there is none). False when something newer is there. */
  write(key: string, value: string, seen: number): Promise<boolean>;
  clear(): Promise<void>;
}

/** The part of the app's store that sync talks to. */
export interface LiveRecords {
  current(key: string): string | undefined;
  receive(key: string, text: string | null): void;
}

interface Saved {
  userId: string;
  /** The server version this device last matched, by key. */
  seen: Record<string, number>;
  /** Changed here and not on the server yet. */
  dirty: string[];
}

const STATE_KEY = 'sync';
const isRecord = (key: string) => key === 'core' || key === 'training' || key.startsWith('diary:');
const READ_AT_ONCE = 50;

/**
 * Keeps the device and the person's account the same. The device copy is always the one in use, so the
 * app works offline. Changes go up when there is a connection, and changes from other devices come down.
 */
export function createSync(kv: KeyValueStore, live: () => LiveRecords, onChange: () => void = () => {}) {
  let saved: Saved | null = null;
  let remote: RemoteRecords | null = null;
  let running: Promise<void> | undefined;
  /** Counts changes per key, to notice one made while the older value was on its way up. */
  const edits = new Map<string, number>();

  const persist = () => kv.set(STATE_KEY, saved ? JSON.stringify(saved) : '');
  const edited = (key: string) => edits.set(key, (edits.get(key) ?? 0) + 1);

  /** What the app reads and writes through. */
  const store: KeyValueStore = {
    get: kv.get,
    getMany: kv.getMany,
    keys: async () => (await kv.keys()).filter(isRecord),
    willSet: edited,
    async set(key, value) {
      edited(key);
      if (saved && !saved.dirty.includes(key)) {
        // Noted first: a crash in between costs one needless upload, not a lost change.
        saved.dirty.push(key);
        await persist();
      }
      await kv.set(key, value);
      onChange();
    },
    /** "Delete all data" means everywhere. If the account can't be reached, nothing is deleted. */
    async clear() {
      if (saved) {
        if (!remote) throw new Error('offline');
        await remote.clear();
        saved = { userId: saved.userId, seen: {}, dirty: [] };
      }
      await kv.clear();
      if (saved) await persist();
    },
  };

  async function localValue(key: string): Promise<string | null> {
    return live().current(key) ?? ((await kv.get(key)) || null);
  }

  async function take(key: string, from: RemoteRecords) {
    const [row] = await from.read([key]);
    if (row) await accept(row);
    else { delete saved!.seen[key]; }
  }

  /** Put a server record on this device, joined with changes made here since. */
  async function accept({ key, value, version }: { key: string; value: string; version: number }) {
    const state = saved!;
    const before = edits.get(key) ?? 0;
    const stored = await localValue(key);
    // From here to `receive` nothing waits, so no change can slip in between.
    const local = live().current(key) ?? stored;
    const changedHere = state.dirty.includes(key) || (edits.get(key) ?? 0) !== before;
    const next = changedHere && local ? mergeRecord(key, local, value, state.seen[key] ? 'local' : 'remote') : value;
    live().receive(key, next);
    state.seen[key] = version;
    if (changedHere) { if (!state.dirty.includes(key)) state.dirty.push(key); } else state.dirty = state.dirty.filter((k) => k !== key);
    await persist();
    await kv.set(key, next);
  }

  async function pull(from: RemoteRecords) {
    const versions = await from.versions();
    const wanted = [...versions].filter(([key, version]) => isRecord(key) && saved!.seen[key] !== version).map(([key]) => key);
    for (let i = 0; i < wanted.length; i += READ_AT_ONCE) {
      for (const row of await from.read(wanted.slice(i, i + READ_AT_ONCE))) await accept(row);
    }
    // Known before and gone now: deleted from another device.
    for (const key of Object.keys(saved!.seen)) {
      if (versions.has(key)) continue;
      delete saved!.seen[key];
      if (saved!.dirty.includes(key)) continue;
      live().receive(key, null);
      await persist();
      await kv.set(key, '');
    }
  }

  async function push(to: RemoteRecords) {
    for (const key of [...saved!.dirty]) {
      for (let attempt = 0; ; attempt++) {
        const edit = edits.get(key) ?? 0;
        const value = await localValue(key);
        const seen = saved!.seen[key] ?? 0;
        if (value !== null && !(await to.write(key, value, seen))) {
          if (attempt === 4) throw new Error('conflict');
          await take(key, to);
          continue;
        }
        if (value !== null) saved!.seen[key] = seen + 1;
        if ((edits.get(key) ?? 0) === edit) saved!.dirty = saved!.dirty.filter((k) => k !== key);
        await persist();
        break;
      }
    }
  }

  return {
    store,

    /** Start syncing for this person. What was logged on the device before signing in is added to the account. */
    async join(userId: string, records: RemoteRecords) {
      const text = await kv.get(STATE_KEY);
      const last = text ? (JSON.parse(text) as Saved) : null;
      if (last && last.userId !== userId) {
        // Someone else's data was left here by a sign-out that didn't finish.
        await kv.clear();
        for (const key of ['core', 'training']) live().receive(key, null);
        saved = { userId, seen: {}, dirty: [] };
      } else {
        saved = last ?? { userId, seen: {}, dirty: (await kv.keys()).filter(isRecord) };
      }
      remote = records;
      await persist();
    },

    /** Bring both sides up to date. Calls made while it runs share the same run. */
    sync(): Promise<void> {
      const from = remote;
      if (!saved || !from) return Promise.resolve();
      running ??= (async () => {
        await pull(from);
        await push(from);
      })().finally(() => { running = undefined; });
      return running;
    },

    hasUnsaved: () => !!saved?.dirty.length,

    /** Stop syncing and take the person's data off this device. It stays in their account. */
    async leave() {
      remote = null;
      await running?.catch(() => {});
      saved = null;
      await kv.clear();
    },
  };
}
