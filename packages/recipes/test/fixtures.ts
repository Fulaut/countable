import type { FoodPreferences, FridgeItem, Goal, MeasureUnit, NutrientProfile } from '@countable/shared';
import { words } from '../src/core/text';
import type { DetailedFood, DraftIngredient, DraftRecipe, RecipeFoods } from '../src/types';

/** Rounded reference-like values, for tests only. */
const ROWS: [name: string, energy: number, protein: number, carbs: number, fat: number, sodium: number, servings: Record<string, number>][] = [
  ['Chicken breast, meat only, raw', 120, 22.5, 0, 2.6, 45, { '3 oz': 85 }],
  ['Chicken breast, meat only, roasted', 165, 31, 0, 3.6, 74, {}],
  ['Eggs, whole, raw', 143, 12.6, 0.7, 9.5, 142, { '1 large': 50, '1 cup': 243 }],
  ['Rolls, egg, frozen', 220, 8, 28, 8, 450, { '1 roll': 85 }],
  ['Milk, whole, 3.25% fat', 61, 3.2, 4.8, 3.3, 43, { '1 cup': 244 }],
  ['Milk chocolate', 535, 7.6, 59, 29.7, 79, { '1 bar': 44 }],
  ['Yogurt, Greek, plain, nonfat', 59, 10.2, 3.6, 0.4, 36, { '1 container': 170, '1 cup': 245 }],
  ['Cheese, parmesan', 392, 35.8, 3.2, 25.8, 1175, { '1 tbsp': 5 }],
  ['Rice, white, long-grain, raw', 365, 7.1, 80, 0.7, 5, { '1 cup': 185 }],
  ['Rice, white, long-grain, cooked', 130, 2.7, 28.2, 0.3, 1, { '1 cup': 158 }],
  ['Oats, rolled, dry', 379, 13.2, 67.7, 6.5, 6, { '1 cup': 81 }],
  ['Spinach, raw', 23, 2.9, 3.6, 0.4, 79, { '1 cup': 30, '1 bunch': 340 }],
  ['Onions, raw', 40, 1.1, 9.3, 0.1, 4, { '1 slice, medium (1/8" thick)': 14, '1 medium': 110 }],
  ['Garlic, raw', 149, 6.4, 33.1, 0.5, 17, { '1 clove': 3 }],
  ['Oil, olive', 884, 0, 0, 100, 2, { '1 tbsp': 13.5 }],
  ['Peanut butter, smooth', 598, 22.2, 22.3, 51.4, 426, { '2 tbsp': 32 }],
  ['Bananas, raw', 89, 1.1, 22.8, 0.3, 1, { '1 medium': 118 }],
  ['Apples, with skin, raw', 52, 0.3, 13.8, 0.2, 1, { '1 medium': 182 }],
  ['Tuna, light, canned in water', 116, 25.5, 0, 0.8, 247, { '1 can': 165 }],
];

export const FOODS: DetailedFood[] = ROWS.map(([name, energy, protein, carbs, fat, sodium, servings], n) => ({
  id: `usda:${n + 1}`, source: 'usda', name, basis: 'g', nutrients: { energy, protein, carbs, fat, sodium },
  servings: Object.entries(servings).map(([label, amount]) => ({ id: label, label, amount })),
}));
export const food = (start: string) => FOODS.find((f) => f.name.startsWith(start))!;

export const foods: RecipeFoods = {
  search: async (q) => FOODS.filter((f) => words(q).some((w) => words(f.name).includes(w))),
  getById: async (id) => FOODS.find((f) => f.id === id) ?? null,
};

export const prefs = (x: Partial<FoodPreferences> = {}): FoodPreferences => ({ diet: 'omnivore', allergies: [], dislikes: [], cravings: [], ...x });

export const item = (id: string, name: string, amount?: number, unit: MeasureUnit = 'g', x: Partial<FridgeItem> = {}): FridgeItem => ({
  id, name, ...(amount ? { quantity: { amount, unit } } : {}), location: 'fridge', addedAt: '2026-12-20T10:00:00Z', ...x,
});

export const ing = (name: string, amount: number, unit: MeasureUnit, x: Partial<DraftIngredient> = {}): DraftIngredient => ({
  name, foodName: name, amount, unit, grams: unit === 'g' ? amount : 50, fridgeItemId: null, optional: false, ...x,
});

export const draft = (title: string, ingredients: DraftIngredient[], x: Partial<DraftRecipe> = {}): DraftRecipe => ({
  slot: null, title, summary: 'Quick and simple.', prepMinutes: 5, cookMinutes: 10, ingredients, steps: ['Cook everything until done.'], ...x,
});

export const goal = (energy: number, protein: number): Goal => ({ direction: 'maintain', weeklyRateKg: 0, targets: { energy: { max: energy }, protein: { min: protein } } });
export const kcal = (n: NutrientProfile) => Math.round(n.energy ?? NaN);
