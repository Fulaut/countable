import type { Food, MeasureUnit, PlannedMeal } from '@countable/shared';

/** Extra detail packages/food-data gives when it has it. */
export type DetailedFood = Food & {
  densityGPerMl?: number;
  mayContain?: string[];
  /** Search can return foods without servings; 'full' ones need no second look. */
  detail?: string;
};

/** What has already happened with a planned meal. Kept meals carry it through a swap. */
export type TrackedMeal = PlannedMeal & {
  /** In the diary, so it is also part of `eaten`. */
  loggedAt?: string;
  /** Its missing food is on the grocery list. */
  listedAt?: string;
};

/** The part of the food data service that recipes use. */
export interface RecipeFoods {
  search(query: string, options?: { limit?: number; signal?: AbortSignal; kind?: 'generic' }): Promise<DetailedFood[]>;
  getById(id: string, options?: { signal?: AbortSignal }): Promise<DetailedFood | null>;
}

/** What the model writes. It never supplies calories or nutrients. */
export interface DraftRecipe {
  /** Which slot of a day plan this is for; null outside plans. */
  slot: string | null;
  title: string;
  summary: string;
  prepMinutes: number;
  cookMinutes: number;
  ingredients: DraftIngredient[];
  steps: string[];
}

export interface DraftIngredient {
  name: string;
  /** Generic name to look up, e.g. "chicken breast, raw". */
  foodName: string;
  amount: number;
  unit: MeasureUnit;
  /** The model's guess at the weight, used only when food data has none. */
  grams: number;
  /** Id of the fridge item it comes from, or null. */
  fridgeItemId: string | null;
  optional: boolean;
}
