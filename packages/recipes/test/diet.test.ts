import { describe, expect, it } from 'vitest';
import { checkRecipe, matchGroup } from '../src/core/diet';
import type { Food, FoodPreferences } from '@countable/shared';

const p = (x: Partial<FoodPreferences>): FoodPreferences => ({ diet: 'omnivore', allergies: [], dislikes: [], cravings: [], ...x });
const run = (names: string[], x: Partial<FoodPreferences>, text: string[] = [], food?: Food) =>
  checkRecipe(names.map((n) => ({ names: [n], food })), text, p(x));
const blocked = (name: string, x: Partial<FoodPreferences>, food?: Food) => run([name], x, [], food).violations.length > 0;

describe('matchGroup', () => {
  it.each([
    ['whole milk', 'milk', 'yes'], ['Eggs', 'egg', 'yes'], ['cherry tomatoes', 'milk', 'no'],
    ['almond milk', 'milk', 'no'], ['almond milk', 'tree_nut', 'yes'], ['peanut butter', 'milk', 'no'],
    ['peanut butter', 'peanut', 'yes'], ['peanut butter', 'tree_nut', 'no'], ['eggplant', 'egg', 'no'],
    ['butternut squash', 'milk', 'no'], ['butternut squash', 'tree_nut', 'no'], ['nutmeg', 'tree_nut', 'no'],
    ['buckwheat', 'wheat', 'no'], ['soy sauce', 'wheat', 'maybe'], ['soy sauce', 'soy', 'yes'],
    ['pesto', 'tree_nut', 'maybe'], ['vegan cheese', 'milk', 'no'], ['vegan cheese', 'tree_nut', 'maybe'],
    ['Crème fraîche', 'milk', 'yes'], ['peppercorns', 'corn', 'no'], ['gluten-free pasta', 'wheat', 'no'], ['gluten-free all-purpose flour', 'wheat', 'no'], ['gluten-free wrap with bread', 'wheat', 'yes'],
    ['vegan curry with cheese', 'milk', 'yes'], ['dairy-free chocolate', 'milk', 'no'], ['chicken and vegan bacon', 'meat', 'yes'], ['turkey sausage', 'pork', 'no'],
    ['kidney beans', 'meat', 'no'], ['oyster mushrooms', 'shellfish', 'no'], ['coconut milk', 'milk', 'no'],
    ['almond milk with cream', 'milk', 'yes'], ['white wine vinegar', 'alcohol', 'no'], ['anchovies', 'fish', 'yes'],
    ['brazil nuts', 'peanut', 'no'], ['mixed nuts', 'peanut', 'maybe'], ['pine nuts', 'tree_nut', 'yes'],
  ])('%s / %s is %s', (text, group, want) => expect(matchGroup(text, group)).toBe(want));
});

describe('checkRecipe', () => {
  it('understands how people write allergies', () => {
    for (const a of ['Milk', 'dairy', 'Lactose intolerance', 'milk allergy', 'allergic to milk']) expect(blocked('cheddar', { allergies: [a] })).toBe(true);
    for (const a of ['nuts', 'Tree Nuts', 'tree_nuts']) expect(blocked('walnuts', { allergies: [a] })).toBe(true);
    expect(blocked('barley', { allergies: ['celiac disease'] })).toBe(true);
  });
  it('matches allergies it has no list for', () => {
    expect(blocked('2 ripe kiwis', { allergies: ['Kiwi'] })).toBe(true);
    expect(blocked('banana', { allergies: ['kiwi'] })).toBe(false);
  });
  it('blocks uncertain foods for allergies but only flags them for a lifestyle diet', () => {
    expect(blocked('pesto', { allergies: ['tree nuts'] })).toBe(true);
    const veg = run(['parmesan'], { diet: 'vegetarian' });
    expect(veg.violations).toEqual([]);
    expect(veg.checkLabel).toHaveLength(1);
  });
  it('lets complete source data clear an uncertain food, and incomplete data not', () => {
    const food: Food = { id: 'openfoodfacts:1', source: 'openfoodfacts', name: 'Pesto', basis: 'g', nutrients: {}, servings: [] };
    expect(blocked('pesto', { allergies: ['tree nuts'] }, { ...food, allergens: ['milk'], ingredientsText: 'basil, oil, parmesan' })).toBe(false);
    expect(blocked('pesto', { allergies: ['tree nuts'] }, { ...food, allergens: [] })).toBe(true);
    expect(blocked('green sauce', { allergies: ['tree nuts'] }, { ...food, allergens: ['en:tree nuts'] })).toBe(true);
    expect(run(['green sauce'], { allergies: ['egg'] }, [], { ...food, name: 'Green sauce' }).checkLabel).toHaveLength(1);
  });
  it('catches foods named only in the steps', () => {
    expect(run(['rice'], { allergies: ['peanut'] }, ['Top with crushed peanuts.']).violations).toHaveLength(1);
  });
  it('checks diets', () => {
    expect(blocked('honey', { diet: 'vegan' })).toBe(true);
    expect(blocked('vegan sausages', { diet: 'vegan' })).toBe(false);
    expect(blocked('salmon', { diet: 'pescatarian' })).toBe(false);
    expect(blocked('chicken breast', { diet: 'pescatarian' })).toBe(true);
    expect(blocked('eggs', { diet: 'vegetarian' })).toBe(false);
  });
  it('lets a person rule out pork or alcohol the same way', () => {
    expect(blocked('bacon', { allergies: ['pork'] })).toBe(true);
    expect(blocked('red wine', { allergies: ['alcohol'] })).toBe(true);
  });
  it('honours disliked foods', () => expect(blocked('fresh cilantro', { dislikes: ['cilantro'] })).toBe(true));
});
