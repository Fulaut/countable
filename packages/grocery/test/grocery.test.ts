import type { DayPlan, FoodPreferences, Recipe, RecipeIngredient, ShoppingListItem } from '@countable/shared';
import { describe, expect, it, vi } from 'vitest';
import { guessAisle } from '../src/aisles';
import { applySwap, cravingSwaps } from '../src/cravings';
import { addItem, addMissing, addMissingFromPlan, markBought, parseEntry } from '../src/list';
import { bestMatch, packsNeeded, scoreMatch, totalCents } from '../src/match';
import { addMeasures, formatMeasure, stepMeasure } from '../src/measure';
import { nameKey } from '../src/names';
import { createInstacartStore } from '../src/providers/instacart';
import { createPracticeStore, PRACTICE_CATALOG } from '../src/providers/practice';
import { isInstacartUrl, parsePostalCode } from '../src/protocol';
import { createInstacartHandler, toInstacartBody } from '../src/server';
import { createGroceryService } from '../src/service';

const prefs = (p: Partial<FoodPreferences> = {}): FoodPreferences => ({
  diet: 'omnivore', allergies: [], dislikes: [], cravings: [], ...p,
});
const listOf = (...entries: string[]) => entries.reduce<ShoppingListItem[]>((l, e) => addItem(l, parseEntry(e)), []);
const need = (name: string, amount: number, unit: RecipeIngredient['quantity']['unit'], inFridge = false) =>
  ({ name, quantity: { amount, unit }, inFridge });
const recipe = (id: string, servings: number, ingredients: RecipeIngredient[]): Recipe => ({
  id, title: id, summary: '', servings, prepMinutes: 5, cookMinutes: 5, ingredients, steps: [],
  nutrientsPerServing: {}, nutritionBasis: 'estimated', createdAt: '2026-12-22T00:00:00Z',
});
const plan = (...meals: [Recipe, number][]): DayPlan => ({
  id: 'd', day: '2026-12-22', aimedFor: { energy: 2600, protein: 200 }, createdAt: '2026-12-22T00:00:00Z',
  meals: meals.map(([r, servings], i) => ({ id: String(i), meal: 'dinner', recipe: r, servings })),
});

describe('list', () => {
  it('reads typed amounts and leaves names alone', () => {
    expect(parseEntry('2 lb chicken thighs')).toEqual({ name: 'chicken thighs', quantity: { amount: 2, unit: 'lb' } });
    expect(parseEntry('1 1/2 cups of rice')).toEqual({ name: 'rice', quantity: { amount: 1.5, unit: 'cup' } });
    expect(parseEntry('½ cup oats')).toEqual({ name: 'oats', quantity: { amount: 0.5, unit: 'cup' } });
    expect(parseEntry('500g beef')).toEqual({ name: 'beef', quantity: { amount: 500, unit: 'g' } });
    expect(parseEntry('6 eggs')).toEqual({ name: 'eggs', quantity: { amount: 6, unit: 'each' } });
    for (const name of ['7up', '2% milk', 'milk', '0 eggs']) expect(parseEntry(name)).toEqual({ name });
  });

  it('knows when two names mean the same thing', () => {
    expect(nameKey('tomatoes, canned')).toBe(nameKey('Canned tomato'));
    expect(nameKey('Onions, finely chopped')).toBe(nameKey('onion'));
    expect(nameKey('almond milk')).not.toBe(nameKey('milk'));
  });

  it('adds amounts together, and keeps lines apart when it cannot', () => {
    expect(addMeasures({ amount: 500, unit: 'g' }, { amount: 1, unit: 'kg' })).toEqual({ amount: 1.5, unit: 'kg' });
    const list = listOf('200 g flour', '1 cup flour');
    expect(list).toHaveLength(2);
  });

  it('starts a new line when the old one is already bought, and never changes its input', () => {
    const before = listOf('2 onions');
    const bought = markBought(before, [before[0]!.id]);
    expect(addItem(bought, { name: 'onion' })).toHaveLength(2);
    expect(before[0]!.checked).toBe(false);
  });

  it('adds only what a recipe is missing', () => {
    const list = addMissing(listOf('1 onion'), recipe('r', 2, [
      need('onions', 2, 'each'), need('rice', 200, 'g', true), need('rice', 50, 'g'),
    ]));
    expect(list.map((i) => [i.name, i.quantity?.amount, i.origin])).toEqual([['onion', 3, 'recipe'], ['rice', 50, 'recipe']]);
  });

  it('shares ingredients across a day and buys enough batches', () => {
    const a = recipe('a', 2, [need('chicken breast', 1, 'lb'), need('garlic', 1, 'each')]);
    const b = recipe('b', 1, [need('garlic', 2, 'each')]);
    const amounts = (p: DayPlan) => Object.fromEntries(addMissingFromPlan([], p).map((i) => [i.name, i.quantity!.amount]));
    expect(amounts(plan([a, 1], [b, 1], [a, 1]))).toEqual({ 'chicken breast': 1, garlic: 3 });
    expect(amounts(plan([a, 3]))).toEqual({ 'chicken breast': 2, garlic: 2 });
  });

  it('sorts into aisles', () => {
    const cases: Record<string, string> = {
      'coconut milk': 'pantry', milk: 'dairy-eggs', 'peanut butter': 'pantry', 'ice cream': 'frozen',
      'tortilla chips': 'snacks-sweets', tortillas: 'bakery', 'canned tomatoes': 'pantry', tomatoes: 'produce',
      'frozen peas': 'frozen', 'chicken broth': 'pantry', eggs: 'dairy-eggs', eggplant: 'produce', gizmo: 'other',
    };
    for (const [name, aisle] of Object.entries(cases)) expect([name, guessAisle(name)]).toEqual([name, aisle]);
  });

  it('steps and shows amounts you can buy', () => {
    expect(formatMeasure({ amount: 1.5, unit: 'each' })).toBe('2');
    expect(stepMeasure(undefined, 1)).toEqual({ amount: 2, unit: 'each' });
    expect(stepMeasure({ amount: 1, unit: 'each' }, -1)).toEqual({ amount: 1, unit: 'each' });
    expect(stepMeasure({ amount: 1, unit: 'lb' }, -1)).toEqual({ amount: 0.75, unit: 'lb' });
  });
});

describe('cravings', () => {
  it('offers a swap for what the person asked for help with', () => {
    const list = listOf('Tortilla chips', 'rice');
    const [swap, ...rest] = cravingSwaps(list, prefs({ cravings: ['chips'] }));
    expect(rest).toEqual([]);
    expect(swap).toMatchObject({ itemId: list[0]!.id, matchedCraving: 'chips', suggestion: 'air-popped popcorn' });
    const swapped = applySwap(list, swap!);
    expect(swapped[0]).toMatchObject({ name: 'air-popped popcorn', id: list[0]!.id });
    expect(cravingSwaps(swapped, prefs({ cravings: ['chips'] }))).toEqual([]);
  });

  it('understands broad cravings but not lookalikes', () => {
    expect(cravingSwaps(listOf('oreo cookies'), prefs({ cravings: ['sweets'] }))).toHaveLength(1);
    expect(cravingSwaps(listOf('sour cream', 'sweet potato'), prefs({ cravings: ['ice cream', 'sweets'] }))).toEqual([]);
  });

  it('respects allergies, dislikes and diet', () => {
    const first = (p: Partial<FoodPreferences>, item = 'chips') =>
      cravingSwaps(listOf(item), prefs({ cravings: ['junk food'], ...p }))[0]!.suggestion;
    expect(first({ allergies: ['corn'] })).toBe('roasted chickpeas');
    expect(first({ allergies: ['corn', 'legumes'] })).toBe('chips, smallest pack');
    expect(first({ diet: 'vegan', dislikes: ['mango'] }, 'ice cream')).toBe('frozen cherries');
    expect(first({ allergies: ['dairy'] }, 'pizza')).toBe('pizza, smallest pack');
  });

  it('leaves recipe ingredients and bought items alone', () => {
    const p = prefs({ cravings: ['chocolate'] });
    expect(cravingSwaps(addMissing([], recipe('r', 1, [need('dark chocolate', 50, 'g')])), p)).toEqual([]);
    const list = listOf('chocolate');
    expect(cravingSwaps(markBought(list, [list[0]!.id]), p)).toEqual([]);
  });
});

describe('matching', () => {
  it('prefers the plain product and refuses a different one', () => {
    expect(scoreMatch('chicken thighs', { name: 'Boneless Chicken Thighs' })).toBeGreaterThan(0.6);
    expect(scoreMatch('almond milk', { name: 'Whole Milk' })).toBe(0);
    expect(scoreMatch('apple', { name: 'Apple Juice' })).toBe(0);
    expect(scoreMatch('chips', { name: 'Potato Chips' })).toBeGreaterThan(0);
  });

  it('works out packs and only totals known prices', () => {
    expect(packsNeeded({ amount: 2, unit: 'lb' }, { amount: 1.5, unit: 'lb' })).toBe(2);
    expect(packsNeeded({ amount: 6, unit: 'each' }, { amount: 12, unit: 'each' })).toBe(1);
    expect(packsNeeded({ amount: 1, unit: 'cup' }, { amount: 2, unit: 'lb' })).toBe(1);
    const line = bestMatch(listOf('3 onions')[0]!, PRACTICE_CATALOG)!;
    expect(line).toMatchObject({ packs: 3, product: { productId: 'p01' } });
    expect(totalCents([line])).toBe(237);
    expect(totalCents([line, { ...line, product: { ...line.product, priceCents: undefined } }])).toBeUndefined();
  });
});

describe('service', () => {
  it('sends only unbought items and reports what it could not find', async () => {
    const service = createGroceryService([createPracticeStore()]);
    const list = listOf('eggs', 'dragon fruit', 'milk');
    const handoff = await service.createHandoff(markBought(list, [list[0]!.id]));
    expect(handoff.unmatchedItemIds).toEqual([list[1]!.id]);
    await expect(service.createHandoff([])).rejects.toMatchObject({ code: 'empty-list' });
    await expect(service.createHandoff(list, { retailer: 'nope' })).rejects.toMatchObject({ code: 'unknown-store' });
  });
});

describe('Instacart', () => {
  const link = 'https://customers.dev.instacart.tools/store/shopping_lists/1';
  const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

  /** App client, our server and a stand-in for Instacart, joined together. */
  function setup(instacart: (url: string, init: RequestInit) => Response, authorize = () => true) {
    const upstream = vi.fn(async (url: unknown, init?: RequestInit) => instacart(String(url), init!));
    const handler = createInstacartHandler({ apiKey: 'secret', environment: 'development', authorize, fetch: upstream });
    const store = createInstacartStore({
      endpoint: 'https://api.example.com/grocery/', fetch: (url, init) => handler(new Request(url as string, init)),
    });
    return { service: createGroceryService([store]), upstream };
  }

  it('turns the list into an Instacart page and reuses it', async () => {
    const { service, upstream } = setup(() => reply({ products_link_url: link }));
    const list = listOf('2 lb chicken thighs', 'milk');
    expect(await service.createHandoff(list)).toEqual({ retailer: 'Instacart', url: link, unmatchedItemIds: [] });
    await service.createHandoff(list);
    expect(upstream).toHaveBeenCalledTimes(1);
    const [url, init] = upstream.mock.calls[0]!;
    expect(url).toBe('https://connect.dev.instacart.tools/idp/v1/products/products_link');
    expect(new Headers(init!.headers).get('authorization')).toBe('Bearer secret');
    expect(JSON.parse(init!.body as string)).toEqual({
      title: 'My grocery list',
      link_type: 'shopping_list',
      line_items: [
        { name: 'chicken thighs', line_item_measurements: [{ quantity: 2, unit: 'pound' }] },
        { name: 'milk' },
      ],
    });
  });

  it('finds nearby stores once the postal code is complete', async () => {
    const { service, upstream } = setup(() => reply({ retailers: [{ retailer_key: 'heb', name: 'H-E-B' }, {}] }));
    expect(await service.nearbyStores({ postalCode: '787' })).toBeUndefined();
    expect(await service.nearbyStores({ postalCode: '78701' })).toEqual([{ id: 'heb', name: 'H-E-B' }]);
    expect(upstream.mock.calls.map((c) => c[0])).toEqual([
      'https://connect.dev.instacart.tools/idp/v1/retailers?postal_code=78701&country_code=US',
    ]);
    expect(parsePostalCode('k1a 0b1')).toEqual({ postalCode: 'K1A0B1', country: 'CA' });
  });

  it('fails kindly, without leaking details, and does not remember failures', async () => {
    let status = 500;
    const { service, upstream } = setup(() => reply({ products_link_url: link }, status));
    await expect(service.createHandoff(listOf('milk'))).rejects.toMatchObject({ code: 'store-unavailable' });
    status = 200;
    await expect(service.createHandoff(listOf('milk'))).resolves.toMatchObject({ url: link });
    expect(upstream).toHaveBeenCalledTimes(2);
  });

  it('refuses strangers, bad input and links to other sites', async () => {
    const { service, upstream } = setup(() => reply({ products_link_url: link }), () => false);
    await expect(service.createHandoff(listOf('milk'))).rejects.toMatchObject({ code: 'store-unavailable' });
    expect(upstream).not.toHaveBeenCalled();

    const handler = createInstacartHandler({ apiKey: 'k', environment: 'development', authorize: () => true, fetch: upstream });
    const post = (body: string) => handler(new Request('https://x.test/handoff', { method: 'POST', body }));
    for (const body of ['', 'null', '{"title":"a","items":[]}', '{"title":"a","items":[null]}', '{"title":"a","items":[{"name":"x","quantity":{"amount":-1,"unit":"g"}}]}']) {
      expect((await post(body)).status).toBe(400);
    }
    for (const url of ['https://evil.com/instacart.com', 'https://instacart.com.evil.com/', 'https://a@evil.com', 'http://instacart.com/', 'https://instacart.com@evil.com/']) {
      expect([url, isInstacartUrl(url)]).toEqual([url, false]);
    }
  });

  it('never sends the same product code twice, which Instacart refuses', () => {
    const items = [{ name: 'a', barcode: '0123456789012' }, { name: 'b', barcode: '0123456789012' }, { name: 'c', barcode: '123' }];
    expect(toInstacartBody({ title: 't', items }).line_items).toEqual([{ name: 'a', upcs: ['00123456789012'] }, { name: 'b' }, { name: 'c' }]);
  });
});
