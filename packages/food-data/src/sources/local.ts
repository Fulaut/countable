import { sameBarcode } from '../barcode';
import { rankFoods } from '../ranking';
import type { Food, FoodSource, FoodSourceId } from '../types';

/** Foods held in memory: the bundled USDA dataset, or sample data in development. Works offline. */
export function localSource(input: Food[] | (() => Promise<Food[]>), id: FoodSourceId = 'usda'): FoodSource {
  // Loaded on first use, so the app does not pay for the dataset at start-up.
  let loading: Promise<{ foods: Food[]; byId: Map<string, Food> }> | undefined;
  const load = () =>
    (loading ??= (Array.isArray(input) ? Promise.resolve(input) : input()).then(
      (foods) => ({ foods, byId: new Map(foods.map((f) => [f.id, f])) }),
      (error) => {
        loading = undefined;
        throw error;
      },
    ));
  return {
    id,
    search: async (query, { limit, kind }) => {
      const { foods } = await load();
      return rankFoods(kind === 'all' ? foods : foods.filter((f) => f.kind === kind), query, limit);
    },
    getById: async (foodId) => (await load()).byId.get(foodId) ?? null,
    getByBarcode: async (gtin) => (await load()).foods.find((f) => f.barcode && sameBarcode(f.barcode, gtin)) ?? null,
  };
}
