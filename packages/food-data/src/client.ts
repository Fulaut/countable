import { normalizeBarcode } from './barcode';
import { abortError, FoodDataError, requestJson, type Fetch } from './http';
import { rankFoods } from './ranking';
import type { Food, FoodData, FoodSource, SearchOptions } from './types';

/** Any key-value store works: AsyncStorage, SQLite, Redis. */
export interface Cache {
  get(key: string): Promise<{ value: unknown; expires: number } | null | undefined>;
  set(key: string, entry: { value: unknown; expires: number }): Promise<void>;
}

export function memoryCache(maxEntries = 1000): Cache {
  const map = new Map<string, { value: unknown; expires: number }>();
  return {
    get: async (key) => map.get(key),
    set: async (key, entry) => {
      map.delete(key);
      map.set(key, entry);
      if (map.size > maxEntries) map.delete(map.keys().next().value!);
    },
  };
}

export interface FoodDataOptions {
  /** Tried in order for barcodes and ids; searched together for text. */
  sources: FoodSource[];
  cache?: Cache;
  /** Called when a source fails but another could still answer. */
  onSourceError?: (source: string, error: unknown) => void;
}

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

export function createFoodData({ sources, cache = memoryCache(), onSourceError }: FoodDataOptions): FoodData {
  async function cached<T>(key: string, ttl: number, load: () => Promise<{ value: T; complete: boolean }>): Promise<T> {
    const hit = await cache.get(key);
    if (hit && hit.expires > Date.now()) return hit.value as T;
    const { value, complete } = await load();
    // An answer given while a source was down is not worth remembering. A "not found" expires sooner.
    if (complete) await cache.set(key, { value, expires: Date.now() + (value === null ? DAY : ttl) });
    return value;
  }

  async function firstHit(call: (s: FoodSource) => Promise<Food | null> | undefined, signal?: AbortSignal): Promise<{ value: Food | null; complete: boolean }> {
    let failure: unknown;
    for (const source of sources) {
      try {
        const food = await call(source);
        if (food) return { value: food, complete: true };
      } catch (error) {
        if (signal?.aborted) throw abortError();
        failure ??= error;
        onSourceError?.(source.id, error);
      }
    }
    // "Not found" would be a guess if any source could not be asked.
    if (failure) throw failure;
    return { value: null, complete: true };
  }

  return {
    async search(query, options) {
      const { limit = 20, kind = 'all', signal }: SearchOptions = typeof options === 'number' ? { limit: options } : (options ?? {});
      const text = query.trim().toLowerCase().replace(/\s+/g, ' ');
      if (text.length < 2) return [];
      return cached(`search:${kind}:${limit}:${text}`, DAY, async () => {
        const able = sources.filter((s) => s.search);
        const settled = await Promise.allSettled(able.map((s) => s.search!(text, { limit, kind, signal })));
        if (signal?.aborted) throw abortError();
        const byId = new Map<string, Food>();
        const failures: unknown[] = [];
        settled.forEach((r, i) => {
          if (r.status === 'rejected') {
            failures.push(r.reason);
            onSourceError?.(able[i]!.id, r.reason);
            return;
          }
          // Prefer the complete record when a bundled and a live source both have the food.
          for (const f of r.value) if (byId.get(f.id)?.detail !== 'full') byId.set(f.id, f);
        });
        if (failures.length && failures.length === able.length) throw failures[0];
        return { value: rankFoods([...byId.values()], text, limit), complete: !failures.length };
      });
    },
    getById: (id, options) => cached(`food:${id}`, 30 * DAY, () => firstHit((s) => s.getById?.(id, options), options?.signal)),
    async getByBarcode(barcode, options) {
      const gtin = normalizeBarcode(barcode);
      if (!gtin) return null;
      return cached(`gtin:${gtin}`, 30 * DAY, () => firstHit((s) => s.getByBarcode?.(gtin, options), options?.signal));
    },
  };
}

/** The same interface over HTTP, for the app. Pairs with `createFoodApiHandler`. */
export function remoteFoodData({ baseUrl, fetch: fetchFn = fetch, headers }: { baseUrl: string; fetch?: Fetch; headers?: Record<string, string> }): FoodData {
  const base = baseUrl.replace(/\/$/, '');
  const call = async (path: string, signal?: AbortSignal) => {
    const json = (await requestJson(fetchFn, 'Food service', base + path, { ...(headers && { headers }), signal })) as { food?: Food; foods?: Food[] } | null;
    return json;
  };
  return {
    async search(query, options) {
      const { limit = 20, kind = 'all', signal }: SearchOptions = typeof options === 'number' ? { limit: options } : (options ?? {});
      const json = await call(`/foods/search?q=${encodeURIComponent(query)}&limit=${limit}&kind=${kind}`, signal);
      if (!json?.foods) throw new FoodDataError('Food service: unexpected response', 'bad-response');
      return json.foods;
    },
    getById: async (id, options) => (await call(`/foods/${encodeURIComponent(id)}`, options?.signal))?.food ?? null,
    getByBarcode: async (code, options) => (await call(`/barcodes/${encodeURIComponent(code)}`, options?.signal))?.food ?? null,
  };
}
