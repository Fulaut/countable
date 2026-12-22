import { createFoodDataService } from '@countable/food-data';
import { createGroceryService, createPracticeStore } from '@countable/grocery';
import { createPracticeRecipeService } from '@countable/recipes';
import type { Food, FoodDataService, RecipeService } from '@countable/shared';
import Constants from 'expo-constants';

/** Where the feature packages are plugged into the app. */
export const foodData: FoodDataService = createFoodDataService({
  // Open Food Facts also wants a contact address here before the app is released.
  openFoodFactsUserAgent: `Countable/${Constants.expoConfig?.version ?? '0'}`,
});

/** The bundled foods unpack on the first search, so do that before anyone types. */
export const warmUpFoods = () => void foodData.search('egg', { limit: 1 }).catch(() => {});

/** Credit line a data source asks for, when the food carries one. */
export function attributionOf(food: Food): string | undefined {
  const value = (food as Food & { attribution?: unknown }).attribution;
  return typeof value === 'string' ? value : undefined;
}

/** No store key is set up yet, so this uses made-up products and orders nothing. */
export const grocery = createGroceryService([createPracticeStore()]);

/** Built-in recipes with calculated nutrition, until the AI server is set up. */
export const recipes: RecipeService = createPracticeRecipeService(foodData);
export const recipesArePractice = true;
