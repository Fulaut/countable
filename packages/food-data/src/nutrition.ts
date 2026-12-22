import { NUTRIENT_IDS, type NutrientId } from './nutrients';
import type { Food, NutrientProfile } from './types';
import { resolveQuantity, type Quantity } from './units';

/** Nutrients in `size` grams (or ml, for foods whose basis is "ml"). Unknown nutrients stay absent. */
export function nutrientsIn(food: Food, size: number): NutrientProfile {
  const out: NutrientProfile = {};
  for (const key of NUTRIENT_IDS) {
    const value = food.nutrients[key];
    if (value !== undefined) out[key] = (value * size) / 100;
  }
  return out;
}

export interface NutritionItem {
  food: Food;
  quantity: Quantity;
  /** Preparation text, e.g. "chopped". */
  hint?: string;
}

export interface NutritionTotal {
  total: NutrientProfile;
  /** For each nutrient, the counted foods that have no value for it: the total is a minimum. */
  missing: Partial<Record<NutrientId, string[]>>;
  /** Items left out because their quantity could not be turned into a weight. */
  unresolved: { item: NutritionItem; reason: string }[];
  /** True when any amount relied on an assumed density. */
  approximate: boolean;
}

/** Add up a meal, a day or a recipe, and report what the totals do not cover. */
export function totalNutrition(items: NutritionItem[]): NutritionTotal {
  const result: NutritionTotal = { total: {}, missing: {}, unresolved: [], approximate: false };
  for (const item of items) {
    const resolved = resolveQuantity(item.food, item.quantity, item.hint);
    if (!resolved.ok) {
      result.unresolved.push({ item, reason: resolved.reason });
      continue;
    }
    result.approximate ||= resolved.approximate;
    const part = nutrientsIn(item.food, resolved.size);
    for (const key of NUTRIENT_IDS) {
      const value = part[key];
      if (value === undefined) (result.missing[key] ??= []).push(item.food.id);
      else result.total[key] = (result.total[key] ?? 0) + value;
    }
  }
  return result;
}

export function divideNutrition(profile: NutrientProfile, servings: number): NutrientProfile {
  if (!(servings > 0)) throw new RangeError('servings must be greater than zero');
  return Object.fromEntries(Object.entries(profile).map(([k, v]) => [k, v / servings])) as NutrientProfile;
}

/** Total carbohydrate minus fibre; undefined when either is unknown. */
export function netCarbs(profile: NutrientProfile): number | undefined {
  if (profile.carbs === undefined || profile.fiber === undefined) return undefined;
  return Math.max(0, profile.carbs - profile.fiber);
}
