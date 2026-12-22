/**
 * What each package gives the app. The app depends only on these interfaces, so
 * each piece can change inside without touching the others.
 */
import type { NutrientProfile } from './nutrients';
import type {
  DayKey, DayPlan, Food, FoodPreferences, FridgeItem, Goal, Meal, PlannedMeal, Recipe, RecipeIngredient, ShoppingListItem,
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

export interface DayPlanRequest {
  day: DayKey;
  goal: Goal;
  fridge: FridgeItem[];
  preferences: FoodPreferences;
  /** What the person has already eaten that day. The plan fills the rest. */
  eaten?: NutrientProfile;
  /** Which meals to plan. Default is three meals and two snacks. */
  slots?: Meal[];
  /** Kept as they are, when the person asks to change only the others. */
  keep?: PlannedMeal[];
  /** Titles not to suggest again. */
  avoidTitles?: string[];
  maxMinutesPerMeal?: number;
  note?: string;
}

/** packages/recipes. Model keys stay on a server; the app never holds one. */
export interface RecipeService {
  suggest(request: RecipeRequest, options?: RequestOptions): Promise<Recipe[]>;
  planDay(request: DayPlanRequest, options?: RequestOptions): Promise<DayPlan>;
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
  /** The same for a whole day, so shared ingredients end up on one line. */
  addMissingFromPlan(list: ShoppingListItem[], plan: DayPlan): ShoppingListItem[];
  cravingSwaps(list: ShoppingListItem[], preferences: FoodPreferences): CravingSwap[];
  createHandoff(
    list: ShoppingListItem[],
    options?: RequestOptions & { retailer?: string; postalCode?: string },
  ): Promise<CheckoutHandoff>;
}

export type MissingIngredient = RecipeIngredient & { inFridge: false };
