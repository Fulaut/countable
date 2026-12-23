import { describe, expect, it } from 'vitest';
import { createSync, type RemoteRecords } from '../src/account/sync';
import { createAppStore } from '../src/state/createStore';
import type { KeyValueStore } from '../src/state/kv.types';

function memory() {
  const data = new Map<string, string>();
  const kv: KeyValueStore = {
    get: async (k) => data.get(k) ?? null, set: async (k, v) => void data.set(k, v),
    getMany: async (ks) => new Map(ks.map((k) => [k, data.get(k) ?? null])), keys: async () => [...data.keys()], clear: async () => data.clear(),
  };
  return { kv, data };
}
/** Behaves like the records table, for one person. */
function server() {
  const rows = new Map<string, { value: string; version: number }>();
  const control = { offline: false, beforeWrite: undefined as (() => void) | undefined };
  const up = () => { if (control.offline) throw new Error('offline'); };
  const remote: RemoteRecords = {
    async versions() { up(); return new Map([...rows].map(([k, r]) => [k, r.version])); },
    async read(keys) { up(); return keys.flatMap((key) => { const r = rows.get(key); return r ? [{ key, ...r }] : []; }); },
    async write(key, value, seen) {
      up(); control.beforeWrite?.(); control.beforeWrite = undefined;
      if ((rows.get(key)?.version ?? 0) !== seen) return false;
      rows.set(key, { value, version: seen + 1 }); return true;
    },
    async clear() { up(); rows.clear(); },
  };
  return { rows, remote, control };
}
async function device() {
  const { kv, data } = memory();
  const sync = createSync(kv, () => app.getState());
  const app = createAppStore(sync.store);
  await app.getState().load();
  return { app, sync, data, days: () => app.getState().diary['2026-01-01']?.map((e) => e.food.name) ?? [] };
}
const settle = () => new Promise((r) => setTimeout(r, 15));
const eat = (name: string) => ({
  day: '2026-01-01', meal: 'lunch' as const, quantity: 1, food: { id: `custom:${name}`, source: 'custom' as const, name, basis: 'g' as const, nutrients: {}, servings: [] },
});
const goal = { direction: 'maintain' as const, weeklyRateKg: 0, targets: {} };

describe('account sync', () => {
  it('brings a second device up to date, and later changes both ways', async () => {
    const s = server();
    const [a, b] = [await device(), await device()];
    a.app.getState().update({ goal: goal as never });
    await a.app.getState().logFood(eat('egg'));
    await settle();
    await a.sync.join('u', s.remote); await a.sync.sync();
    expect(a.sync.hasUnsaved()).toBe(false);

    await b.sync.join('u', s.remote); await b.sync.sync();
    await b.app.getState().loadDays(['2026-01-01']);
    expect(b.app.getState().goal).toEqual(goal);
    expect(b.days()).toEqual(['egg']);

    await b.app.getState().logFood(eat('rice')); await settle(); await b.sync.sync();
    await a.sync.sync();
    expect(a.days()).toEqual(['egg', 'rice']);
  });

  it('keeps food logged on two devices that were both offline', async () => {
    const s = server();
    const [a, b] = [await device(), await device()];
    await a.sync.join('u', s.remote); await b.sync.join('u', s.remote);
    await a.app.getState().logFood(eat('egg')); await b.app.getState().logFood(eat('rice'));
    await settle();
    await a.sync.sync(); await b.sync.sync(); await a.sync.sync();
    expect(a.days().sort()).toEqual(['egg', 'rice']);
    expect(b.days().sort()).toEqual(['egg', 'rice']);
    expect(a.sync.hasUnsaved() || b.sync.hasUnsaved()).toBe(false);
  });

  it('adds what a guest logged to an existing account, without replacing its goal', async () => {
    const s = server();
    const [a, b] = [await device(), await device()];
    a.app.getState().update({ goal: { ...goal, targets: { energy: { min: 1 } } } as never }); await settle();
    await a.sync.join('u', s.remote); await a.sync.sync();
    b.app.getState().update({ goal: goal as never }); await b.app.getState().logFood(eat('rice')); await settle();
    await b.sync.join('u', s.remote); await b.sync.sync(); await a.sync.sync();
    expect(b.app.getState().goal!.targets).toEqual({ energy: { min: 1 } });
    await a.app.getState().loadDays(['2026-01-01']);
    expect(a.days()).toEqual(['rice']);
  });

  it('merges when another device writes in the middle of an upload', async () => {
    const s = server();
    const a = await device();
    await a.sync.join('u', s.remote);
    await a.app.getState().logFood(eat('egg')); await settle();
    s.control.beforeWrite = () => { s.rows.set('diary:2026-01-01', { version: 1, value: JSON.stringify([{ ...eat('rice'), id: 'other', loggedAt: '2026-01-01T00:00:00Z' }]) }); s.rows.delete('core'); };
    await a.sync.sync();
    expect(a.days().sort()).toEqual(['egg', 'rice']);
    expect(JSON.parse(s.rows.get('diary:2026-01-01')!.value)).toHaveLength(2);
  });

  it('uploads a change made while the older value was on its way', async () => {
    const s = server();
    const a = await device();
    await a.sync.join('u', s.remote);
    a.app.getState().update({ postalCode: '1' }); await settle();
    s.control.beforeWrite = () => a.app.getState().update({ postalCode: '2' });
    await a.sync.sync(); await settle();
    expect(a.sync.hasUnsaved()).toBe(true);
    await a.sync.sync();
    expect(JSON.parse(s.rows.get('core')!.value).postalCode).toBe('2');
    expect(a.sync.hasUnsaved()).toBe(false);
  });

  it('keeps working offline, and catches up', async () => {
    const s = server();
    const a = await device();
    await a.sync.join('u', s.remote);
    s.control.offline = true;
    await a.app.getState().logFood(eat('egg')); await settle();
    await expect(a.sync.sync()).rejects.toThrow('offline');
    expect(a.days()).toEqual(['egg']);
    expect(a.sync.hasUnsaved()).toBe(true);
    s.control.offline = false;
    await a.sync.sync();
    expect(s.rows.has('diary:2026-01-01')).toBe(true);
  });

  it('deletes everywhere, or not at all when offline', async () => {
    const s = server();
    const [a, b] = [await device(), await device()];
    await a.sync.join('u', s.remote); await b.sync.join('u', s.remote);
    await a.app.getState().logFood(eat('egg')); a.app.getState().update({ goal: goal as never }); await settle();
    await a.sync.sync(); await b.sync.sync(); await b.app.getState().loadDays(['2026-01-01']);
    s.control.offline = true;
    await expect(a.app.getState().deleteAll()).rejects.toThrow();
    expect(a.app.getState().goal).toEqual(goal);
    s.control.offline = false;
    await a.app.getState().deleteAll();
    await b.sync.sync();
    expect(b.days()).toEqual([]);
    expect(b.app.getState().goal).toBeNull();
    expect(s.rows.size).toBe(0);
  });

  it('leaves nothing on the device after signing out, and nothing leaks to the next person', async () => {
    const [s1, s2] = [server(), server()];
    const a = await device();
    await a.sync.join('one', s1.remote);
    await a.app.getState().logFood(eat('egg')); await settle(); await a.sync.sync();
    await a.sync.leave(); await a.app.getState().load();
    expect(a.data.size).toBe(0);
    await a.sync.join('two', s2.remote); await a.sync.sync();
    await a.app.getState().loadDays(['2026-01-01']);
    expect(a.days()).toEqual([]);
    expect(s2.rows.size).toBe(0);
  });
});
