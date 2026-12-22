import type { DayPlan, Measure, MeasureUnit, Recipe, ShoppingListItem } from '@countable/shared';
import { AISLES, guessAisle } from './aisles';
import { addMeasures, isValidMeasure } from './measure';
import { nameKey } from './names';

export interface NewItem {
  name: string;
  quantity?: Measure;
  origin?: ShoppingListItem['origin'];
  recipeId?: string;
  foodId?: string;
}

let counter = 0;
/** React Native has no crypto.randomUUID, and these ids only need to be unique on one list. */
function newId(): string {
  counter += 1;
  return `li_${Date.now().toString(36)}_${counter.toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

/** undefined means the amounts can't be added, so the item needs its own line. */
function mergeQuantity(a?: Measure, b?: Measure): { quantity?: Measure } | undefined {
  if (!a || !b) return { quantity: a ?? b };
  const quantity = addMeasures(a, b);
  return quantity && { quantity };
}

/**
 * Adds to a list, joining an unbought line for the same thing when the amounts
 * can be added. Grams and cups can't, so those stay as two lines.
 */
export function addItem(list: ShoppingListItem[], input: NewItem): ShoppingListItem[] {
  const name = input.name.trim().replace(/\s+/g, ' ');
  if (!name) return list;
  const quantity = isValidMeasure(input.quantity) ? input.quantity : undefined;
  const key = nameKey(name);

  for (const [index, item] of list.entries()) {
    if (item.checked) continue;
    const same = nameKey(item.name) === key || (!!input.foodId && item.foodId === input.foodId);
    const merged = same ? mergeQuantity(item.quantity, quantity) : undefined;
    if (merged) {
      const next = [...list];
      next[index] = {
        ...item,
        ...merged,
        // A recipe that needs it makes it planned, whoever added it first.
        origin: input.origin === 'recipe' ? 'recipe' : item.origin,
        recipeId: item.recipeId ?? input.recipeId,
        foodId: item.foodId ?? input.foodId,
      };
      return next;
    }
  }

  return [...list, {
    id: newId(),
    name,
    quantity,
    aisle: guessAisle(name),
    checked: false,
    origin: input.origin ?? 'manual',
    recipeId: input.recipeId,
    foodId: input.foodId,
    addedAt: new Date().toISOString(),
  }];
}

export function addMissing(list: ShoppingListItem[], recipe: Recipe): ShoppingListItem[] {
  return addBatches(list, recipe, 1);
}

function addBatches(list: ShoppingListItem[], recipe: Recipe, batches: number): ShoppingListItem[] {
  return recipe.ingredients
    .filter((i) => !i.inFridge)
    .reduce((acc, i) => addItem(acc, {
      name: i.name,
      quantity: { ...i.quantity, amount: i.quantity.amount * batches },
      origin: 'recipe',
      recipeId: recipe.id,
      foodId: i.foodId,
    }), list);
}

/** A recipe eaten at two meals is bought once if one batch covers both. */
export function addMissingFromPlan(list: ShoppingListItem[], plan: DayPlan): ShoppingListItem[] {
  const recipes = new Map<string, { recipe: Recipe; servings: number }>();
  for (const { recipe, servings } of plan.meals) {
    const seen = recipes.get(recipe.id);
    recipes.set(recipe.id, { recipe, servings: servings + (seen?.servings ?? 0) });
  }
  return [...recipes.values()].reduce((acc, { recipe, servings }) => {
    const batches = recipe.servings > 0 ? Math.max(1, Math.ceil(servings / recipe.servings - 0.01)) : 1;
    return addBatches(acc, recipe, batches);
  }, list);
}

export function updateItem(
  list: ShoppingListItem[], id: string, change: Partial<Omit<ShoppingListItem, 'id'>>,
): ShoppingListItem[] {
  return list.map((item) => (item.id === id ? { ...item, ...change } : item));
}

export function removeItem(list: ShoppingListItem[], id: string): ShoppingListItem[] {
  return list.filter((item) => item.id !== id);
}

export function markBought(list: ShoppingListItem[], ids: readonly string[]): ShoppingListItem[] {
  const bought = new Set(ids);
  return list.map((item) => (bought.has(item.id) ? { ...item, checked: true } : item));
}

export const toBuyItems = (list: ShoppingListItem[]) => list.filter((item) => !item.checked);

export function groupByAisle(list: ShoppingListItem[]) {
  return AISLES
    .map((aisle) => ({ ...aisle, items: list.filter((item) => item.aisle === aisle.id) }))
    .filter((group) => group.items.length > 0);
}

const FRACTIONS: Record<string, number> = { '½': 0.5, '¼': 0.25, '¾': 0.75, '⅓': 1 / 3, '⅔': 2 / 3 };
const UNIT_WORDS: Record<string, MeasureUnit> = {
  g: 'g', gram: 'g', grams: 'g', kg: 'kg', kilo: 'kg', kilos: 'kg', ml: 'ml', l: 'l', liter: 'l', liters: 'l',
  litre: 'l', litres: 'l', oz: 'oz', ounce: 'oz', ounces: 'oz', lb: 'lb', lbs: 'lb', pound: 'lb', pounds: 'lb',
  tsp: 'tsp', teaspoon: 'tsp', teaspoons: 'tsp', tbsp: 'tbsp', tablespoon: 'tbsp', tablespoons: 'tbsp',
  cup: 'cup', cups: 'cup',
};

/** Reads what someone types: '2 lb chicken thighs', '1/2 cup rice', '6 eggs', 'milk'. */
export function parseEntry(text: string): { name: string; quantity?: Measure } {
  const trimmed = text.trim();
  const match = /^(?:(\d+)\s+)?(\d+\/\d+|\d+(?:[.,]\d+)?|[½¼¾⅓⅔])\s*(?:x\s+)?(.+)$/i.exec(trimmed);
  if (!match) return { name: trimmed };
  const [, whole, number = '', rest = ''] = match;
  // '7up' and '2% milk' are names, not amounts.
  const unitMatch = /^([a-z]+)\.?\s+(?:of\s+)?(.+)$/i.exec(rest);
  const unit = unitMatch && UNIT_WORDS[unitMatch[1]!.toLowerCase()];
  const spaced = /\s$/.test(trimmed.slice(0, trimmed.length - rest.length));
  if (!unit && (!spaced || rest.startsWith('%'))) return { name: trimmed };

  let amount: number;
  if (number in FRACTIONS) amount = FRACTIONS[number]!;
  else if (number.includes('/')) {
    const [top, bottom] = number.split('/').map(Number);
    amount = top! / bottom!;
  } else if (whole) return { name: trimmed };
  else amount = Number(number.replace(',', '.'));
  amount = Math.round((amount + Number(whole ?? 0)) * 100) / 100;

  const quantity: Measure = { amount, unit: unit || 'each' };
  if (!isValidMeasure(quantity)) return { name: trimmed };
  return { name: unit ? unitMatch![2]! : rest, quantity };
}
