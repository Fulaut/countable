import { NUTRIENT_IDS, type NutrientId, type NutrientProfile } from './nutrients';
import type { DayPlan, DiaryEntry, Food, Recipe, Serving } from './types';

export function scaleNutrients(profile: NutrientProfile, factor: number): NutrientProfile {
  const out: NutrientProfile = {};
  for (const id of NUTRIENT_IDS) {
    const value = profile[id];
    if (value !== undefined) out[id] = value * factor;
  }
  return out;
}

export interface NutrientSum {
  totals: NutrientProfile;
  /** For each nutrient, how many of the summed profiles did not report it. */
  missing: Partial<Record<NutrientId, number>>;
}

export function sumNutrients(profiles: NutrientProfile[]): NutrientSum {
  const totals: NutrientProfile = {};
  const missing: NutrientSum['missing'] = {};
  for (const profile of profiles) {
    for (const id of NUTRIENT_IDS) {
      const value = profile[id];
      if (value === undefined) missing[id] = (missing[id] ?? 0) + 1;
      else totals[id] = (totals[id] ?? 0) + value;
    }
  }
  return { totals, missing };
}

/** Grams (or ml) for a quantity of a serving; without a serving, quantity is g/ml. */
export function amountOf(quantity: number, serving?: Serving): number {
  return serving ? quantity * serving.amount : quantity;
}

export function nutrientsFor(food: Food, quantity: number, serving?: Serving): NutrientProfile {
  return scaleNutrients(food.nutrients, amountOf(quantity, serving) / 100);
}

export function entryNutrients(entry: DiaryEntry): NutrientProfile {
  return nutrientsFor(entry.food, entry.quantity, entry.serving);
}

/**
 * Turn a recipe into a loggable food. One serving is treated as 100 "g" so the
 * per-100 maths gives per-serving nutrients exactly, whatever the dish weighs.
 */
export function recipeAsFood(recipe: Recipe): Food {
  return {
    id: `recipe:${recipe.id}`,
    source: 'recipe',
    name: recipe.title,
    basis: 'g',
    nutrients: recipe.nutrientsPerServing,
    servings: [{ id: 'serving', label: '1 serving', amount: 100 }],
  };
}

/** What the person gets from eating the whole plan. */
export function planNutrients(plan: DayPlan): NutrientSum {
  return sumNutrients(plan.meals.map((m) => scaleNutrients(m.recipe.nutrientsPerServing, m.servings)));
}
