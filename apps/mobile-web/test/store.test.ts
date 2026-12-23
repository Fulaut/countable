import type { Food } from '@countable/shared';
import { describe, expect, it } from 'vitest';
import { createAppStore } from '../src/state/createStore';
import type { KeyValueStore } from '../src/state/kv.types';

function memory() {
  const data = new Map<string, string>();
  const control = { failWrites: false, failReads: false };
  const tick = () => new Promise((r) => setTimeout(r, 0));
  const kv: KeyValueStore = {
    async get(k) { await tick(); if (control.failReads) throw new Error('read'); return data.get(k) ?? null; },
    async set(k, v) { await tick(); if (control.failWrites) throw new Error('full'); data.set(k, v); },
    async getMany(ks) { await tick(); return new Map(ks.map((k) => [k, data.get(k) ?? null])); },
    async keys() { return [...data.keys()]; },
    async clear() { data.clear(); },
  };
  return { kv, data, control };
}
const settle = () => new Promise((r) => setTimeout(r, 30));
const food: Food = { id: 'custom:1', source: 'custom', name: 'Rice', basis: 'g', nutrients: { energy: 130 }, servings: [] };
const log = { day: '2026-01-01', meal: 'lunch' as const, food, quantity: 200 };

describe('store', () => {
  it('keeps the diary across restarts', async () => {
    const { kv } = memory();
    const a = createAppStore(kv);
    await a.getState().load();
    await a.getState().logFood(log);
    await settle();
    const b = createAppStore(kv);
    await b.getState().load();
    await b.getState().loadDays(['2026-01-01']);
    expect(b.getState().diary['2026-01-01']).toHaveLength(1);
    expect(b.getState().recents[0]!.id).toBe('custom:1');
  });

  it('adds to a stored day that was not loaded yet, instead of replacing it', async () => {
    const { kv } = memory();
    const a = createAppStore(kv);
    await a.getState().logFood(log);
    await settle();
    const b = createAppStore(kv);
    await b.getState().logFood(log);
    expect(b.getState().diary['2026-01-01']).toHaveLength(2);
  });

  it('undoes a removal in place', async () => {
    const s = createAppStore(memory().kv);
    await s.getState().logFood(log);
    await s.getState().logFood({ ...log, quantity: 1 });
    const first = s.getState().diary['2026-01-01']![0]!;
    s.getState().removeEntry('2026-01-01', first.id);
    expect(s.getState().diary['2026-01-01']).toHaveLength(1);
    s.getState().notice!.undo!();
    expect(s.getState().diary['2026-01-01']![0]!.id).toBe(first.id);
  });

  it('reports a failed save and writes it with the next one', async () => {
    const { kv, data, control } = memory();
    const s = createAppStore(kv);
    await s.getState().load();
    control.failWrites = true;
    await s.getState().logFood(log);
    await settle();
    expect(s.getState().saveFailed).toBe(true);
    control.failWrites = false;
    s.getState().logWeight({ day: '2026-01-01', kg: 70 });
    await settle();
    expect(s.getState().saveFailed).toBe(false);
    expect(JSON.parse(data.get('diary:2026-01-01')!)).toHaveLength(1);
  });

  it('does not come up empty when storage cannot be read', async () => {
    const { kv, control } = memory();
    control.failReads = true;
    const s = createAppStore(kv);
    await s.getState().load();
    expect(s.getState().status).toBe('failed');
  });

  it('copies a meal with new ids', async () => {
    const s = createAppStore(memory().kv);
    await s.getState().logFood(log);
    await s.getState().copyMeal('2026-01-01', '2026-01-02', 'lunch');
    const [copy] = s.getState().diary['2026-01-02']!;
    expect(copy!.day).toBe('2026-01-02');
    expect(copy!.id).not.toBe(s.getState().diary['2026-01-01']![0]!.id);
  });

  it('exports every day, and deletes everything', async () => {
    const { kv, data } = memory();
    const s = createAppStore(kv);
    await s.getState().logFood(log);
    await settle();
    expect(Object.keys(JSON.parse(await s.getState().exportAll()).diary)).toEqual(['2026-01-01']);
    await s.getState().deleteAll();
    await settle();
    expect(data.size).toBe(0);
  });

  it('keeps workouts, ratings and presets across restarts, in the export, and out after deleting', async () => {
    const { kv, data } = memory();
    const a = createAppStore(kv);
    await a.getState().load();
    a.getState().updateTraining({ workouts: [{ id: 'w', day: '2026-01-01', name: 'Push', exercises: [], loggedAt: '2026-01-01T10:00:00Z' }], workoutRatings: { '2026-01-01': 8 } });
    a.getState().rateRecipe('Chili', 9);
    await settle();
    const b = createAppStore(kv);
    await b.getState().load();
    expect(b.getState().workouts[0]!.name).toBe('Push');
    expect(b.getState().recipeRatings).toEqual({ Chili: 9 });
    b.getState().rateRecipe('Chili', undefined);
    expect(b.getState().recipeRatings).toEqual({});
    expect(JSON.parse(await b.getState().exportAll()).workoutRatings).toEqual({ '2026-01-01': 8 });
    await b.getState().deleteAll();
    expect(b.getState().workouts).toEqual([]);
    expect(data.size).toBe(0);
  });
});
