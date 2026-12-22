import type { NutrientId } from '../src/nutrients';
import type { Food } from '../src/types';
import { densityFromServings } from '../src/units';

/**
 * Test data only. Values are typed in by hand as approximations of common reference figures;
 * they were NOT downloaded from USDA.
 */
const COLS: NutrientId[] = ['energy', 'protein', 'fat', 'saturatedFat', 'carbs', 'fiber', 'sugars', 'sodium', 'potassium', 'calcium', 'iron', 'vitaminC', 'cholesterol'];

const ROWS: [name: string, category: string, values: number[], servings: [number, string, number][]][] = [
  ['Chicken breast, meat only, raw', 'Poultry', [120, 22.5, 2.6, 0.6, 0, 0, 0, 45, 334, 5, 0.4, 0, 73], [[1, 'breast half', 118], [3, 'oz', 85]]],
  ['Chicken breast, meat only, roasted', 'Poultry', [165, 31, 3.6, 1, 0, 0, 0, 74, 256, 15, 1, 0, 85], [[1, 'breast half', 86], [1, 'cup, chopped', 140]]],
  ['Beef, ground, 80% lean, raw', 'Beef', [254, 17.2, 20, 7.6, 0, 0, 0, 66, 270, 18, 1.9, 0, 71], [[4, 'oz', 113]]],
  ['Salmon, Atlantic, farmed, raw', 'Fish', [208, 20.4, 13.4, 3.1, 0, 0, 0, 59, 363, 9, 0.3, 3.9, 55], [[1, 'fillet', 198]]],
  ['Eggs, whole, raw', 'Dairy and eggs', [143, 12.6, 9.5, 3.1, 0.7, 0, 0.4, 142, 138, 56, 1.8, 0, 372], [[1, 'large', 50], [1, 'medium', 44], [1, 'cup', 243]]],
  ['Milk, whole, 3.25% fat', 'Dairy and eggs', [61, 3.2, 3.3, 1.9, 4.8, 0, 5, 43, 132, 113, 0, 0, 10], [[1, 'cup', 244], [1, 'tbsp', 15]]],
  ['Yogurt, Greek, plain, nonfat', 'Dairy and eggs', [59, 10.2, 0.4, 0.1, 3.6, 0, 3.2, 36, 141, 110, 0.1, 0, 5], [[1, 'container', 170]]],
  ['Cheese, cheddar', 'Dairy and eggs', [403, 22.9, 33.3, 18.9, 3.4, 0, 0.5, 653, 76, 710, 0.1, 0, 99], [[1, 'cup, shredded', 113], [1, 'slice', 28]]],
  ['Butter, salted', 'Dairy and eggs', [717, 0.9, 81.1, 51.4, 0.1, 0, 0.1, 643, 24, 24, 0, 0, 215], [[1, 'tbsp', 14.2], [1, 'cup', 227], [1, 'stick', 113]]],
  ['Rice, white, long-grain, raw', 'Grains', [365, 7.1, 0.7, 0.2, 80, 1.3, 0.1, 5, 115, 28, 0.8, 0, 0], [[1, 'cup', 185]]],
  ['Rice, white, long-grain, cooked', 'Grains', [130, 2.7, 0.3, 0.1, 28.2, 0.4, 0.1, 1, 35, 10, 0.2, 0, 0], [[1, 'cup', 158]]],
  ['Pasta, dry', 'Grains', [371, 13, 1.5, 0.3, 74.7, 3.2, 2.7, 6, 223, 21, 1.3, 0, 0], [[2, 'oz', 57], [1, 'cup', 91]]],
  ['Oats, rolled, dry', 'Grains', [379, 13.2, 6.5, 1.1, 67.7, 10.1, 1, 6, 362, 52, 4.3, 0, 0], [[1, 'cup', 81]]],
  ['Bread, whole-wheat', 'Grains', [252, 12.5, 3.5, 0.7, 42.7, 6, 4.3, 455, 254, 161, 2.5, 0, 0], [[1, 'slice', 32]]],
  ['Wheat flour, white, all-purpose', 'Grains', [364, 10.3, 1, 0.2, 76.3, 2.7, 0.3, 2, 107, 15, 1.2, 0, 0], [[1, 'cup', 125]]],
  ['Black beans, cooked, boiled', 'Legumes', [132, 8.9, 0.5, 0.1, 23.7, 8.7, 0.3, 1, 355, 27, 2.1, 0, 0], [[1, 'cup', 172]]],
  ['Chickpeas, cooked, boiled', 'Legumes', [164, 8.9, 2.6, 0.3, 27.4, 7.6, 4.8, 7, 291, 49, 2.9, 1.3, 0], [[1, 'cup', 164]]],
  ['Lentils, cooked, boiled', 'Legumes', [116, 9, 0.4, 0.1, 20.1, 7.9, 1.8, 2, 369, 19, 3.3, 1.5, 0], [[1, 'cup', 198]]],
  ['Tofu, firm, raw', 'Legumes', [144, 17.3, 8.7, 1.3, 2.8, 2.3, 0.6, 14, 237, 683, 2.7, 0.2, 0], [[0.5, 'cup', 126]]],
  ['Peanut butter, smooth', 'Legumes', [598, 22.2, 51.4, 10.3, 22.3, 5, 10.5, 426, 558, 49, 1.7, 0, 0], [[2, 'tbsp', 32]]],
  ['Almonds', 'Nuts', [579, 21.2, 49.9, 3.8, 21.6, 12.5, 4.4, 1, 733, 269, 3.7, 0, 0], [[1, 'cup, whole', 143], [1, 'oz', 28.35]]],
  ['Onions, raw', 'Vegetables', [40, 1.1, 0.1, 0, 9.3, 1.7, 4.2, 4, 146, 23, 0.2, 7.4, 0], [[1, 'cup, chopped', 160], [1, 'medium', 110], [1, 'large', 150], [1, 'slice', 14]]],
  ['Garlic, raw', 'Vegetables', [149, 6.4, 0.5, 0.1, 33.1, 2.1, 1, 17, 401, 181, 1.7, 31.2, 0], [[1, 'clove', 3], [1, 'tsp', 2.8]]],
  ['Tomatoes, red, ripe, raw', 'Vegetables', [18, 0.9, 0.2, 0, 3.9, 1.2, 2.6, 5, 237, 10, 0.3, 13.7, 0], [[1, 'medium', 123], [1, 'cup, chopped', 180]]],
  ['Carrots, raw', 'Vegetables', [41, 0.9, 0.2, 0, 9.6, 2.8, 4.7, 69, 320, 33, 0.3, 5.9, 0], [[1, 'medium', 61], [1, 'cup, chopped', 128]]],
  ['Broccoli, raw', 'Vegetables', [34, 2.8, 0.4, 0.1, 6.6, 2.6, 1.7, 33, 316, 47, 0.7, 89.2, 0], [[1, 'cup, chopped', 91], [1, 'stalk', 151]]],
  ['Spinach, raw', 'Vegetables', [23, 2.9, 0.4, 0.1, 3.6, 2.2, 0.4, 79, 558, 99, 2.7, 28.1, 0], [[1, 'cup', 30], [1, 'bunch', 340]]],
  ['Peppers, bell, red, raw', 'Vegetables', [26, 1, 0.3, 0.1, 6, 2.1, 4.2, 4, 211, 7, 0.4, 128, 0], [[1, 'medium', 119], [1, 'cup, chopped', 149]]],
  ['Potatoes, flesh and skin, raw', 'Vegetables', [77, 2, 0.1, 0, 17.5, 2.1, 0.8, 6, 425, 12, 0.8, 19.7, 0], [[1, 'medium', 213]]],
  ['Avocados, raw', 'Fruit', [160, 2, 14.7, 2.1, 8.5, 6.7, 0.7, 7, 485, 12, 0.6, 10, 0], [[1, 'fruit', 201], [1, 'cup, sliced', 146]]],
  ['Apples, with skin, raw', 'Fruit', [52, 0.3, 0.2, 0, 13.8, 2.4, 10.4, 1, 107, 6, 0.1, 4.6, 0], [[1, 'medium', 182], [1, 'cup, sliced', 109]]],
  ['Bananas, raw', 'Fruit', [89, 1.1, 0.3, 0.1, 22.8, 2.6, 12.2, 1, 358, 5, 0.3, 8.7, 0], [[1, 'medium', 118], [1, 'cup, sliced', 150]]],
  ['Lemon juice, raw', 'Fruit', [22, 0.4, 0.2, 0, 6.9, 0.3, 2.5, 1, 103, 6, 0.1, 38.7, 0], [[1, 'cup', 244], [1, 'tbsp', 15]]],
  ['Oil, olive', 'Fats and oils', [884, 0, 100, 13.8, 0, 0, 0, 2, 1, 1, 0.6, 0, 0], [[1, 'tbsp', 13.5], [1, 'cup', 216]]],
  ['Sugars, granulated', 'Sweets', [387, 0, 0, 0, 100, 0, 99.8, 1, 2, 1, 0.1, 0, 0], [[1, 'cup', 200], [1, 'tsp', 4.2]]],
  ['Honey', 'Sweets', [304, 0.3, 0, 0, 82.4, 0.2, 82.1, 4, 52, 6, 0.4, 0.5, 0], [[1, 'tbsp', 21]]],
  ['Salt, table', 'Spices', [0, 0, 0, 0, 0, 0, 0, 38758, 8, 24, 0.3, 0, 0], [[1, 'tsp', 6]]],
];

export const sampleFoods: Food[] = ROWS.map(([name, category, values, rows]) => {
  const servings = rows.map(([count, unit, amount], i) => ({ id: `p${i}`, label: `${count} ${unit}`, amount, count, unit }));
  const density = densityFromServings(servings);
  return {
    id: `sample:${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/-$/, '')}`,
    source: 'custom', name, kind: 'generic', category, basis: 'g',
    nutrients: Object.fromEntries(COLS.map((k, i) => [k, values[i]!])),
    servings, ...(density && { densityGPerMl: density }), detail: 'full', attribution: 'Sample data for development',
  };
});
