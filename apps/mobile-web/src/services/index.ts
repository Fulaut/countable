import { createFoodDataService } from '@countable/food-data';
import type { Food, FoodDataService } from '@countable/shared';
import Constants from 'expo-constants';

/** Where the feature packages are plugged into the app. */
export const foodData: FoodDataService = createFoodDataService({
  openFoodFactsUserAgent: `Countable/${Constants.expoConfig?.version ?? '0'}`,
});

/** Credit line a data source asks for, when the food carries one. */
export function attributionOf(food: Food): string | undefined {
  const value = (food as Food & { attribution?: unknown }).attribution;
  return typeof value === 'string' ? value : undefined;
}
