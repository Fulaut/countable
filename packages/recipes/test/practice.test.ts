import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { createFoodDataService } from '@countable/food-data';
import { planNutrients } from '@countable/shared';
import { describe, expect, it } from 'vitest';
import { checkRecipe } from '../src/core/diet';
import { createPracticeRecipeService } from '../src/practice';
import { goal, item, kcal, prefs } from './fixtures';

const service = createPracticeRecipeService(createFoodDataService());
const base = { day: '2026-12-22', goal: goal(2600, 200), fridge: [] };

describe('sample recipes with the real food data', () => {
  it('reach 2,600 kcal and 200 g of protein from an empty fridge', async () => {
    const plan = await service.planDay({ ...base, preferences: prefs() });
    const { totals } = planNutrients(plan);
    expect(Math.abs(kcal(totals) / 2600 - 1)).toBeLessThan(0.05);
    expect(totals.protein).toBeGreaterThan(190);
    expect(plan.warnings).toBeUndefined();
    expect(new Set(plan.meals.map((m) => m.recipe.title)).size).toBe(5);
    expect(plan.meals.every((m) => m.recipe.nutritionBasis === 'calculated')).toBe(true);
  }, 30_000);
  it.each([['vegan', []], ['vegetarian', ['milk']], ['pescatarian', ['gluten']], ['omnivore', ['milk', 'egg', 'peanut', 'tree nuts']]] as const)(
    'respect %s with allergies %s', async (diet, allergies) => {
      const preferences = prefs({ diet, allergies: [...allergies] });
      const plan = await service.planDay({ ...base, preferences });
      expect(plan.warnings).toBeUndefined();
      for (const { recipe } of plan.meals) {
        expect(checkRecipe(recipe.ingredients.map((i) => ({ names: [i.name] })), [recipe.title, ...recipe.steps], preferences).violations).toEqual([]);
      }
    }, 30_000);
  it('start with what is in the fridge', async () => {
    const [first] = await service.suggest({
      fridge: [item('a', 'Salmon'), item('b', 'Potatoes'), item('c', 'Spinach'), item('d', 'Lemon juice'), item('e', 'Olive oil')],
      preferences: prefs(), servings: 2, meal: 'dinner', maxMissingIngredients: 0,
    });
    expect(first!.title).toBe('Salmon with potatoes and spinach');
    expect(first!.ingredients.every((i) => i.inFridge)).toBe(true);
  }, 30_000);
});

it('the app entry never pulls in the model SDK', () => {
  const seen = new Set<string>();
  const outside = new Set<string>();
  const visit = (file: string) => {
    if (seen.has(file)) return;
    seen.add(file);
    for (const m of readFileSync(file, 'utf8').matchAll(/^(?:import|export)(?! type)[^;]*? from '([^']+)'/gm)) {
      if (!m[1]!.startsWith('.')) { outside.add(m[1]!); continue; }
      const path = resolve(dirname(file), m[1]!);
      visit([`${path}.ts`, `${path}.tsx`].find((p) => { try { readFileSync(p); return true; } catch { return false; } })!);
    }
  };
  visit(resolve(import.meta.dirname, '../src/index.ts'));
  expect(seen.size).toBeGreaterThan(10);
  expect([...outside].filter((m) => m.includes('anthropic'))).toEqual([]);
});
