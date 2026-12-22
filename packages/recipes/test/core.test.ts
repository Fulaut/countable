import { describe, expect, it } from 'vitest';
import { balance } from '../src/core/balance';
import { buildRecipe } from '../src/core/build';
import { addFridgeItem, consumeIngredients, daysLeft, expiryState, isDay, sortByExpiry } from '../src/core/fridge';
import { bestMatch, foodLookup } from '../src/core/match';
import { amountFor } from '../src/core/units';
import type { DraftRecipe } from '../src/types';
import type { FridgeItem, RecipeRequest } from '@countable/shared';
import { draft, food, foods, FOODS, ing, item, kcal, prefs } from './fixtures';

const build = async (d: DraftRecipe, fridge: FridgeItem[] = [], x: Partial<RecipeRequest> = {}) =>
  buildRecipe(d, { fridge, preferences: prefs(), servings: 1, ...x }, fridge, foodLookup(foods), { id: 'r1', createdAt: 't' });

describe('matching foods', () => {
  it.each([
    ['eggs', 'Eggs, whole, raw'], ['2 large eggs', 'Eggs, whole, raw'], ['milk', 'Milk, whole, 3.25% fat'],
    ['chicken breast, raw', 'Chicken breast, meat only, raw'], ['roasted chicken breast', 'Chicken breast, meat only, roasted'],
    ['white rice', 'Rice, white, long-grain, raw'], ['cooked white rice', 'Rice, white, long-grain, cooked'],
    ['extra virgin olive oil', 'Oil, olive'], ['garlic cloves', 'Garlic, raw'], ['canned tuna', 'Tuna, light, canned in water'],
  ])('%s', (q, want) => expect(bestMatch(q, FOODS)?.name).toBe(want));
  it('admits when nothing fits', () => {
    expect(bestMatch('dragon fruit', FOODS)).toBeNull();
    expect(bestMatch('cream cheese', FOODS)?.name).not.toBe('Milk chocolate');
  });
});

describe('weights', () => {
  const g = (amount: number, unit: Parameters<typeof ing>[2], name: string, f: string) => amountFor({ amount, unit }, name, food(f))?.value;
  it('uses servings from the food', () => {
    expect(g(2, 'cup', 'rice', 'Rice, white, long-grain, raw')).toBe(370);
    expect(g(1, 'tbsp', 'peanut butter', 'Peanut')).toBe(16);
    expect(g(3, 'each', 'garlic cloves', 'Garlic')).toBe(9);
    expect(g(1, 'each', 'onion', 'Onions')).toBe(110); // the whole onion, not the slice
    expect(g(1, 'lb', 'chicken', 'Chicken')).toBeCloseTo(453.6, 1);
  });
  it('says so when it cannot tell', () => expect(g(1, 'each', 'spinach', 'Spinach')).toBeUndefined());
});

describe('fridge', () => {
  const today = '2026-12-22';
  it('knows what is expiring', () => {
    expect(daysLeft({ expiresOn: '2027-01-01' }, today)).toBe(10);
    expect(expiryState(item('a', 'x', 1, 'g', { expiresOn: '2026-12-22' }), today)).toBe('soon');
    expect(expiryState(item('a', 'x', 1, 'g', { expiresOn: '2026-12-21' }), today)).toBe('expired');
    expect(expiryState(item('a', 'x', 1, 'g', { expiresOn: '2026-12-21', location: 'freezer' }), today)).toBe('ok');
    expect(isDay('2026-02-30')).toBe(false);
    const list = [item('a', 'Apple'), item('b', 'Beef', 1, 'g', { expiresOn: '2026-12-25' }), item('c', 'Cod', 1, 'g', { expiresOn: '2026-12-23' })];
    expect(sortByExpiry(list, today).map((i) => i.id)).toEqual(['c', 'b', 'a']);
  });
  it('merges only like with like', () => {
    const one = addFridgeItem([item('a', 'Egg', 4, 'each')], item('b', 'eggs', 6, 'each'));
    expect(one).toHaveLength(1);
    expect(one[0]!.quantity!.amount).toBe(10);
    expect(addFridgeItem(one, item('c', 'Eggs', 6, 'each', { expiresOn: '2027-01-01' }))).toHaveLength(2);
  });
  it('uses food up after cooking', () => {
    const fridge = [item('a', 'Rice', 1, 'kg'), item('b', 'Eggs', 2, 'each'), item('c', 'Milk')];
    const row = (id: string, amount: number, unit: 'g' | 'each') => ({ name: id, quantity: { amount, unit }, inFridge: true, fridgeItemId: id });
    const r = consumeIngredients(fridge, { ingredients: [row('a', 200, 'g'), row('b', 2, 'each'), row('c', 100, 'g')] });
    expect(r.items.map((i) => [i.id, i.quantity?.amount])).toEqual([['a', 0.8], ['c', undefined]]);
    expect(r.check.map((i) => i.id)).toEqual(['c']);
  });
});

describe('building a recipe', () => {
  it('works out nutrition from food data, per serving', async () => {
    const { recipe } = await build(draft('Chicken and rice', [ing('chicken breast, raw', 300, 'g'), ing('white rice', 1, 'cup'), ing('salt', 1, 'g')]), [], { servings: 2 });
    expect(kcal(recipe.nutrientsPerServing)).toBe(Math.round((300 * 1.2 + 185 * 3.65) / 2));
    expect(recipe.nutrientsPerServing.sodium).toBeCloseTo((135 + 9.25 + 387.58) / 2, 1);
    expect(recipe.nutrientsPerServing.iron).toBeUndefined();
    expect(recipe.nutritionBasis).toBe('calculated');
  });
  it('is open about estimates and gaps', async () => {
    const guess = await build(draft('Spinach', [ing('spinach', 1, 'each', { grams: 80 })]));
    expect(guess.recipe.nutritionBasis).toBe('estimated');
    const gap = await build(draft('Odd', [ing('dragon fruit', 200, 'g'), ing('banana', 1, 'each')]));
    expect(gap.problems[0]).toMatchObject({ hard: true });
  });
  it('splits what is there from what to buy', async () => {
    const fridge = [item('e', 'Eggs', 2, 'each'), item('r', 'Rice', 500, 'g', { foodId: food('Rice, white, long-grain, raw').id })];
    const { recipe } = await build(draft('Fried rice', [ing('eggs', 5, 'each', { fridgeItemId: 'e' }), ing('rice', 1, 'cup', { fridgeItemId: 'r' }), ing('olive oil', 1, 'tbsp'), ing('water', 1, 'cup')]), fridge);
    expect(recipe.ingredients.map((i) => [i.name, i.quantity.amount, i.inFridge])).toEqual([
      ['eggs', 2, true], ['eggs', 3, false], ['rice', 1, true], ['olive oil', 1, false], ['water', 1, true],
    ]);
  });
  it('does not count the same egg twice', async () => {
    const { recipe } = await build(draft('Eggs', [ing('eggs', 2, 'each'), ing('egg', 2, 'each')]), [item('e', 'Eggs', 2, 'each')]);
    expect(recipe.ingredients.map((i) => i.inFridge)).toEqual([true, false]);
  });
  it('finds a fridge item the model forgot to link', async () => {
    const { recipe } = await build(draft('Banana', [ing('bananas', 1, 'each')]), [item('b', 'Banana', 3, 'each')]);
    expect(recipe.ingredients[0]).toMatchObject({ inFridge: true, fridgeItemId: 'b' });
  });
  it('checks the fridge item itself, whatever the model calls it', async () => {
    const { problems } = await build(draft('Toast', [ing('spread', 30, 'g', { fridgeItemId: 'p' })]), [item('p', 'Peanut butter', 200)], { preferences: prefs({ allergies: ['peanuts'] }) });
    expect(problems.some((p) => p.hard && p.reason.includes('peanut allergy'))).toBe(true);
  });
  it('will not send anyone to buy what they crave, but may use it up', async () => {
    const d = draft('Banana toast', [ing('peanut butter', 30, 'g'), ing('banana', 1, 'each')]);
    const preferences = prefs({ cravings: ['peanut butter'] });
    expect((await build(d, [], { preferences })).problems.some((p) => p.hard)).toBe(true);
    expect((await build(d, [item('p', 'Peanut butter', 100)], { preferences })).problems).toEqual([]);
  });
  it('holds to calories, time and shopping limits', async () => {
    const d = draft('Rice', [ing('white rice', 300, 'g'), ing('olive oil', 2, 'tbsp')]);
    const over = await build(d, [], { remainingToday: { energy: 700 } });
    expect(over.problems).toMatchObject([{ hard: false }]);
    expect(over.recipe.warnings?.join()).toContain('over what is left today');
    expect((await build(d, [], { maxMissingIngredients: 1 })).problems).toMatchObject([{ hard: true }]);
    expect((await build(d, [], { maxMinutes: 10 })).problems).toMatchObject([{ hard: true }]);
  });
});

describe('balance', () => {
  it('reaches calories and protein together when the dishes allow it', () => {
    const dishes = [{ energy: 550, protein: 45 }, { energy: 700, protein: 60 }, { energy: 750, protein: 40 }, { energy: 150, protein: 18 }, { energy: 250, protein: 10 }];
    const s = balance(dishes, { energy: 2600, protein: 200 });
    const sum = (k: 'energy' | 'protein') => dishes.reduce((n, d, i) => n + d[k] * s[i]!, 0);
    expect(Math.abs(sum('energy') / 2600 - 1)).toBeLessThan(0.02);
    expect(sum('protein')).toBeGreaterThan(196);
    expect(s.every((x) => x >= 0.5 && x <= 1.8)).toBe(true);
  });
});
