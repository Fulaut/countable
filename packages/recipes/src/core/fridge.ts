import type { DayKey, FridgeItem, Recipe } from '@countable/shared';
import { phrase } from './text';
import { convert, tidy } from './units';

export type ExpiryState = 'expired' | 'soon' | 'ok' | 'none';
const SOON_DAYS = 3;

const dayNumber = (key: DayKey) => Date.parse(`${key.slice(0, 10)}T00:00:00Z`) / 86_400_000;

/** The person's own calendar day, which can differ from the UTC one. */
export function localDay(now = new Date()): DayKey {
  const two = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
}

export const isDay = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && Number.isFinite(dayNumber(s))
  && new Date(`${s}T00:00:00Z`).toISOString().startsWith(s);

/** Whole days until the date, negative once it has passed, null without a date. */
export function daysLeft(item: Pick<FridgeItem, 'expiresOn'>, today: DayKey): number | null {
  if (!item.expiresOn) return null;
  const n = dayNumber(item.expiresOn) - dayNumber(today);
  return Number.isFinite(n) ? n : null;
}

/** Frozen food keeps past its date, so the freezer never counts as expired. */
export function expiryState(item: Pick<FridgeItem, 'expiresOn' | 'location'>, today: DayKey): ExpiryState {
  const n = daysLeft(item, today);
  if (n === null) return 'none';
  if (item.location === 'freezer') return 'ok';
  return n < 0 ? 'expired' : n <= SOON_DAYS ? 'soon' : 'ok';
}

export function sortByExpiry(items: FridgeItem[], today: DayKey): FridgeItem[] {
  const key = (i: FridgeItem) => (i.location === 'freezer' ? 1e6 : daysLeft(i, today) ?? 1e6);
  return [...items].sort((a, b) => key(a) - key(b) || a.name.localeCompare(b.name));
}

/** Adds an item, merging only when it is the same food with the same date in the same place. */
export function addFridgeItem(items: FridgeItem[], item: FridgeItem): FridgeItem[] {
  const i = items.findIndex((x) => phrase(x.name) === phrase(item.name) && x.foodId === item.foodId && x.location === item.location
    && x.expiresOn === item.expiresOn && x.quantity && item.quantity && convert(item.quantity, x.quantity.unit) !== null);
  if (i < 0) return [...items, item];
  return items.map((x, n) => {
    if (n !== i || !x.quantity || !item.quantity) return x;
    return { ...x, quantity: { ...x.quantity, amount: tidy(x.quantity.amount + convert(item.quantity, x.quantity.unit)!) } };
  });
}

/**
 * Takes a cooked recipe out of the fridge. Items whose amount is unknown or cannot be compared are
 * left alone and returned in `check`, for the person to update.
 */
export function consumeIngredients(items: FridgeItem[], recipe: Pick<Recipe, 'ingredients'>): { items: FridgeItem[]; check: FridgeItem[] } {
  let next = items;
  const check: FridgeItem[] = [];
  for (const ing of recipe.ingredients) {
    const item = ing.inFridge && ing.fridgeItemId ? next.find((i) => i.id === ing.fridgeItemId) : undefined;
    if (!item) continue;
    const q = item.quantity;
    const used = q ? convert(ing.quantity, q.unit) ?? (ing.grams ? convert({ amount: ing.grams, unit: 'g' }, q.unit) : null) : null;
    if (!q || used === null) {
      if (!check.includes(item)) check.push(item);
      continue;
    }
    const left = q.amount - used;
    // Under 2% left is rounding, not food.
    next = left <= q.amount * 0.02
      ? next.filter((i) => i.id !== item.id)
      : next.map((i) => (i.id === item.id ? { ...i, quantity: { ...q, amount: tidy(left) } } : i));
  }
  return { items: next, check };
}
