import { describe, expect, it } from 'vitest';
import { entryNutrients, nutrientsFor, recipeAsFood, sumNutrients, type Food, type Recipe } from '../src';

const egg: Food = {
  id: 'usda:1', source: 'usda', name: 'Egg', basis: 'g',
  nutrients: { energy: 143, protein: 12.6 },
  servings: [{ id: 'large', label: '1 large', amount: 50 }],
};

describe('nutrient maths', () => {
  it('scales by serving and by plain grams', () => {
    expect(nutrientsFor(egg, 2, egg.servings[0]).energy).toBeCloseTo(143);
    expect(nutrientsFor(egg, 50).protein).toBeCloseTo(6.3);
  });
  it('keeps unknown nutrients unknown and counts them', () => {
    const { totals, missing } = sumNutrients([{ energy: 100, iron: 2 }, { energy: 50 }]);
    expect(totals).toEqual({ energy: 150, iron: 2 });
    expect(missing.energy).toBeUndefined();
    expect(missing.iron).toBe(1);
    expect(totals.zinc).toBeUndefined();
  });
  it('logs a recipe per serving', () => {
    const recipe: Recipe = {
      id: 'r1', title: 'Soup', summary: '', servings: 2, prepMinutes: 5, cookMinutes: 10,
      ingredients: [], steps: [], nutrientsPerServing: { energy: 320 },
      nutritionBasis: 'calculated', createdAt: '2026-01-01T00:00:00Z',
    };
    const food = recipeAsFood(recipe);
    const entry = { id: 'e', day: '2026-01-01', meal: 'lunch' as const, food, quantity: 1.5, serving: food.servings[0], loggedAt: '' };
    expect(entryNutrients(entry).energy).toBeCloseTo(480);
  });
});
