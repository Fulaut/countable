/**
 * What each package gives the app. The app depends only on these interfaces, so
 * each piece can change inside without touching the others.
 */
import type { NutrientProfile } from './nutrients';
import type {
  DayKey, Food, FoodPreferences, FridgeItem, Meal, Recipe, RecipeIngredient, ShoppingListItem,
} from './types';

export interface RequestOptions {
  signal?: AbortSignal;
}

/** packages/food-data */
export interface FoodDataService {
  search(query: string, options?: RequestOptions & { limit?: number }): Promise<Food[]>;
  getById(id: string, options?: RequestOptions): Promise<Food | null>;
  getByBarcode(barcode: string, options?: RequestOptions): Promise<Food | null>;
}

export interface RecipeRequest {
  fridge: FridgeItem[];
  preferences: FoodPreferences;
  servings: number;
  /** What is left of today's targets, per person. */
  remainingToday?: NutrientProfile;
  /** The day in the person's own time zone. */
  today?: DayKey;
  meal?: Meal;
  /** Meals still to eat today, this one included, so one dish doesn't use up the day. */
  mealsLeft?: number;
  maxMinutes?: number;
  /** How many ingredients may be bought. 0 means only what is in the fridge. */
  maxMissingIngredients?: number;
  /** Free text, e.g. 'something warm, no oven'. */
  note?: string;
  count?: number;
}

/** packages/recipes. Model keys stay on a server; the app never holds one. */
export interface RecipeService {
  suggest(request: RecipeRequest, options?: RequestOptions): Promise<Recipe[]>;
}

/** A gentle swap for something on the list the person said they crave. */
export interface CravingSwap {
  itemId: string;
  matchedCraving: string;
  suggestion: string;
  reason: string;
}

export interface CheckoutHandoff {
  retailer: string;
  /** Page or deep link where the person reviews and pays. The app never pays. */
  url: string;
  unmatchedItemIds: string[];
}

/** packages/grocery */
export interface GroceryService {
  /** Merge what a recipe is missing into the list, adding up duplicates. */
  addMissing(list: ShoppingListItem[], recipe: Recipe): ShoppingListItem[];
  cravingSwaps(list: ShoppingListItem[], preferences: FoodPreferences): CravingSwap[];
  createHandoff(
    list: ShoppingListItem[],
    options?: RequestOptions & { retailer?: string; postalCode?: string },
  ): Promise<CheckoutHandoff>;
}

export type MissingIngredient = RecipeIngredient & { inFridge: false };
