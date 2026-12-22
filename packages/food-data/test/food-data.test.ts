import { describe, expect, it, vi } from 'vitest';
import { allergensFromOffTags, allergensFromStatement } from '../src/allergens';
import { expandUpcE, normalizeBarcode } from '../src/barcode';
import { decodeDataset, encodeDataset } from '../src/dataset';
import type { FoodDataService } from '@countable/shared';
import {
  createFoodData, divideNutrition, localSource, matchIngredient, netCarbs, NUTRIENT_IDS, openFoodFactsSource, parseIngredient,
  percentDailyValue, remoteFoodData, resolveQuantity, toCatalogueUnit, totalNutrition, usdaSource, type Food,
} from '../src/index';
import { sampleFoods } from './sample';
import { createFoodDataService } from '../src/service';
import { createFoodApiHandler } from '../src/server';
import { foodFromOff } from '../src/sources/off';
import { foodFromFdc } from '../src/sources/usda';

const data = createFoodData({ sources: [localSource(sampleFoods, 'custom')] });
const food = (start: string): Food => sampleFoods.find((f) => f.name.startsWith(start))!;
const reply = (body: unknown, status = 200, headers = {}) => new Response(JSON.stringify(body), { status, headers });

describe('barcodes', () => {
  it('normalises like Open Food Facts', () => {
    expect(normalizeBarcode('034000470693')).toBe('0034000470693');
    expect(normalizeBarcode('00034000470693')).toBe('0034000470693');
    expect(normalizeBarcode('3017620422003')).toBe('3017620422003');
    expect(normalizeBarcode('96385074')).toBe('96385074');
  });
  it('rejects misreads and non-barcodes', () => {
    expect(normalizeBarcode('034000470694')).toBeNull();
    expect(normalizeBarcode('hello')).toBeNull();
  });
  it('expands UPC-E', () => {
    expect(expandUpcE('04252614')).toBe('042100005264');
    expect(normalizeBarcode('04252614', 'upc_e')).toBe('0042100005264');
  });
});

describe('allergens', () => {
  it('leaves unknown undefined, never empty', () => {
    expect(allergensFromOffTags([])).toBeUndefined();
    expect(allergensFromOffTags(undefined)).toBeUndefined();
    expect(allergensFromStatement('SUGAR, MILK POWDER')).toEqual({});
  });
  it('keeps tags it does not know', () => {
    expect(allergensFromOffTags(['en:milk', 'en:nuts', 'fr:kiwi'])).toEqual(['milk', 'tree-nut', 'kiwi']);
  });
  it('reads label statements', () => {
    expect(allergensFromStatement('SUGAR. CONTAINS: MILK, SOY. MAY CONTAIN PEANUTS AND ALMONDS.')).toEqual({ allergens: ['milk', 'soy'], mayContain: ['peanut', 'tree-nut'] });
    expect(allergensFromStatement('Water. Contains wheat and egg')).toEqual({ allergens: ['egg', 'wheat'] });
    expect(allergensFromStatement('CONTAINS 2% OR LESS OF: SOY LECITHIN, SALT')).toEqual({});
    expect(allergensFromStatement('CONTAINS: MILK MADE IN A FACILITY THAT PROCESSES PEANUTS')).toEqual({ allergens: ['milk'] });
    expect(allergensFromStatement('Contains no peanuts')).toEqual({});
  });
});

describe('quantities', () => {
  const grams = (f: Food, amount: number, unit: string, hint?: string) => {
    const r = resolveQuantity(f, { amount, unit }, hint);
    return r.ok ? r.size : r.reason;
  };
  it('converts mass, servings and volume', () => {
    expect(grams(food('Onions'), 1, 'lb')).toBeCloseTo(453.59);
    expect(grams(food('Garlic'), 2, 'cloves')).toBe(6);
    expect(grams(food('Eggs'), 2, 'large')).toBe(100);
    expect(grams(food('Peanut butter'), 1, 'tbsp')).toBe(16);
    expect(grams(food('Oil'), 1, 'tsp')).toBeCloseTo(4.5, 1);
  });
  it('reads a bare count as whole items', () => {
    expect(grams(food('Onions'), 2, '')).toBe(220);
    expect(grams(food('Onions'), 1, '', 'large')).toBe(150);
    expect(grams(food('Avocados'), 1, '')).toBe(201);
  });
  it('refuses to guess', () => {
    expect(grams(food('Salmon'), 1, 'cup')).toBe('no-density');
    expect(grams(food('Honey'), 1, 'bunch')).toBe('unknown-unit');
    expect(grams(food('Honey'), NaN, 'g')).toBe('invalid-amount');
  });
  it('flags weights of ml-based foods as approximate', () => {
    const cola: Food = { ...food('Milk'), basis: 'ml', servings: [], densityGPerMl: undefined };
    expect(resolveQuantity(cola, { amount: 100, unit: 'g' })).toMatchObject({ ok: true, size: 100, approximate: true });
  });
});

describe('nutrition', () => {
  it('totals a recipe and reports gaps', () => {
    const noIron = { ...food('Honey'), nutrients: { energy: 304, carbs: 82.4 } };
    const r = totalNutrition([
      { food: food('Eggs'), quantity: { amount: 2, unit: 'large' } },
      { food: noIron, quantity: { amount: 1, unit: 'tbsp' } },
      { food: food('Salmon'), quantity: { amount: 1, unit: 'cup' } },
    ]);
    expect(r.total.energy).toBeCloseTo(143 + 63.84);
    expect(r.total.iron).toBeCloseTo(1.8);
    expect(r.missing.iron).toEqual([noIron.id]);
    expect(r.missing.energy).toBeUndefined();
    expect(r.unresolved).toHaveLength(1);
    expect(divideNutrition(r.total, 2).energy).toBeCloseTo(103.42);
  });
  it('converts units', () => {
    expect(toCatalogueUnit('vitaminD', 400, 'IU')).toBe(10);
    expect(toCatalogueUnit('vitaminA', 400, 'IU')).toBeUndefined();
    expect(toCatalogueUnit('sodium', 0.4, 'g')).toBeCloseTo(400);
    expect(toCatalogueUnit('energy', 418.4, 'kJ')).toBeCloseTo(100);
    expect(percentDailyValue('iron', 9)).toBe(50);
    expect(percentDailyValue('leucine', 1)).toBeUndefined();
    expect(netCarbs({ carbs: 10 })).toBeUndefined();
  });
});

describe('search and matching', () => {
  it.each([
    ['chicken breast', 'Chicken breast, meat only, raw'], ['egg', 'Eggs, whole, raw'], ['olive oil', 'Oil, olive'], ['ground beef', 'Beef, ground'],
    ['red capsicum', 'Peppers, bell'], ['cooked rice', 'Rice, white, long-grain, cooked'], ['all-purpose flour', 'Wheat flour'], ['onio', 'Onions, raw'],
    ['tomatoes', 'Tomatoes'], ['milk', 'Milk, whole'],
  ])('%s', async (q, expected) => {
    expect((await data.search(q, 5))[0]?.name).toMatch(new RegExp(`^${expected}`));
  });
  it('returns nothing for nonsense', async () => expect(await data.search('zzqx')).toEqual([]));

  it.each([
    ['1 1/2 cups diced yellow onions, rinsed', { amount: 1.5, unit: 'cup' }, 'yellow onions'],
    ['½ tsp salt', { amount: 0.5, unit: 'tsp' }, 'salt'], ['3 garlic cloves, minced', { amount: 3, unit: 'clove' }, 'garlic'],
    ['2 large eggs', { amount: 2, unit: '' }, 'eggs'], ['500g chicken breast', { amount: 500, unit: 'g' }, 'chicken breast'],
    ['2-3 carrots', { amount: 2.5, unit: '' }, 'carrots'], ['salt to taste', null, 'salt'], ['8 fl oz milk', { amount: 8, unit: 'fl oz' }, 'milk'],
  ])('parses %s', (line, quantity, name) => expect(parseIngredient(line)).toMatchObject({ quantity, name }));

  it('matches and weighs an ingredient line', async () => {
    const m = await matchIngredient(data, '2 large eggs');
    expect(m.food?.name).toBe('Eggs, whole, raw');
    expect(m.amount).toMatchObject({ ok: true, size: 100 });
    expect(m.confidence).toBeGreaterThan(0.6);
    expect((await matchIngredient(data, '1 cup unobtainium')).food).toBeNull();
  });
});

const FDC_SEARCH = {
  fdcId: 1, description: 'Chicken, breast, raw', dataType: 'SR Legacy',
  foodNutrients: [{ nutrientId: 1008, unitName: 'KCAL', value: 120 }, { nutrientId: 1003, unitName: 'G', value: 22.5 }],
};
const FDC_BRANDED = {
  fdcId: 9, description: 'CHOCOLATE BAR', dataType: 'Branded', brandOwner: 'ACME', gtinUpc: '00034000470693', servingSize: 40, servingSizeUnit: 'GRM',
  householdServingFullText: '1/2 BAR', ingredients: 'SUGAR, COCOA. CONTAINS: MILK.', foodNutrients: [{ nutrient: { id: 1093, unitName: 'mg' }, amount: 80 }],
};

describe('USDA', () => {
  it('maps details, servings and energy fallbacks', () => {
    const f = foodFromFdc({
      fdcId: 2, description: 'Onions', dataType: 'Foundation',
      foodNutrients: [1003, 1004, 1005].map((id) => ({ nutrient: { id, unitName: 'g' }, amount: 10 })),
      foodPortions: [
        { id: 5, amount: 1, gramWeight: 160, modifier: 'chopped', measureUnit: { name: 'cup' } },
        { id: 6, gramWeight: 110, portionDescription: '1 medium', modifier: '10043' },
        { id: 7, gramWeight: 100, portionDescription: 'Quantity not specified' },
      ],
    }, 'full');
    expect(f.nutrients.energy).toBe(170);
    expect(f.energyFromMacros).toBe(true);
    expect(f.nutrients.iron).toBeUndefined();
    expect(f.servings.map((p) => p.label)).toEqual(['1 cup, chopped', '1 medium']);
    expect(f.densityGPerMl).toBeCloseTo(0.676, 2);
  });
  it('looks up barcodes, keeping the key out of the URL', async () => {
    const calls: [string, RequestInit][] = [];
    const fetch = vi.fn(async (url: string, init: RequestInit) => {
      calls.push([url, init]);
      return reply(url.includes('/search') ? { foods: [FDC_BRANDED, { ...FDC_BRANDED, fdcId: 3, gtinUpc: '111' }] } : FDC_BRANDED);
    }) as unknown as typeof globalThis.fetch;
    const d = createFoodData({ sources: [usdaSource({ apiKey: 'secret', fetch })] });
    const f = await d.getByBarcode('034000470693');
    expect(f).toMatchObject({ id: 'usda:9', name: 'Chocolate Bar', barcode: '0034000470693', allergens: ['milk'], nutrients: { sodium: 80 } });
    expect(f!.servings[0]).toMatchObject({ count: 0.5, unit: 'bar', amount: 40 });
    expect(resolveQuantity(f!, { amount: 1, unit: 'bar' })).toMatchObject({ size: 80 });
    expect(calls.every(([url]) => !url.includes('secret'))).toBe(true);
    await d.getByBarcode('0034000470693');
    expect(calls).toHaveLength(2);
  });
});

const OFF = {
  code: '3017620422003', product_name: 'Spread', brands: 'Brand, Other', serving_size: '15 g', serving_quantity: '15', serving_quantity_unit: 'g',
  countries_tags: ['en:france', 'en:united-states'], allergens_tags: ['en:milk'], traces_tags: [],
  nutrition: { aggregated_set: { per: '100g', preparation: 'as_sold', nutrients: {
    'energy-kj': { value: 2252, unit: 'kJ' }, carbohydrates: { value: 57.5, unit: 'g' }, fiber: { value: 3, unit: 'g' }, iron: { value: 0.002, unit: 'g', source: 'estimate' }, salt: { value: 0.1, unit: 'g' },
  } } },
};

describe('Open Food Facts', () => {
  it('converts salt, kJ and European carbohydrates', () => {
    const f = foodFromOff(OFF)!;
    expect(f.nutrients.energy).toBeCloseTo(538.2, 1);
    expect(f.nutrients.sodium).toBeCloseTo(40);
    expect(f.nutrients.carbs).toBe(60.5);
    expect(f.nutrients.iron).toBeUndefined();
    expect(f.estimatedNutrients).toEqual({ iron: 2 });
    expect(f).toMatchObject({ brand: 'Brand', allergens: ['milk'], basis: 'g' });
    expect(f.mayContain).toBeUndefined();
    expect(foodFromOff({ ...OFF, countries_tags: ['en:united-states'] })!.nutrients.carbs).toBe(57.5);
  });
  it('treats a form filled with zeros as unknown', () => {
    const zeros = Object.fromEntries(['vitamin-a', 'vitamin-c', 'calcium', 'iron', 'zinc', 'copper', 'magnesium', 'potassium', 'sodium'].map((k) => [k, { value: 0, unit: 'g' }]));
    const f = foodFromOff({ ...OFF, nutrition: { aggregated_set: { per: '100g', nutrients: { ...zeros, fat: { value: 0, unit: 'g' } } } } })!;
    expect(f.nutrients).toEqual({ fat: 0 });
  });
  it('ignores values it cannot place', () => {
    const set = { ...OFF.nutrition.aggregated_set, preparation: 'prepared' };
    expect(foodFromOff({ ...OFF, nutrition: { aggregated_set: set } })!.nutrients).toEqual({});
  });
  it('stops before the 15-a-minute limit', async () => {
    const fetch = vi.fn(async () => reply({ status: 'success', product: OFF })) as unknown as typeof globalThis.fetch;
    const s = openFoodFactsSource({ userAgent: 'Test/1', fetch });
    for (let i = 0; i < 15; i++) await s.getByBarcode!('3017620422003');
    await expect(s.getByBarcode!('3017620422003')).rejects.toMatchObject({ code: 'rate-limited' });
    expect(fetch).toHaveBeenCalledTimes(15);
  });
});

describe('bundled USDA foods', () => {
  // The return type also proves the package satisfies the shared contract.
  const service: FoodDataService = createFoodDataService({ fetch: () => Promise.reject(new Error('no network in this test')) });
  it.each([
    ['chicken breast', /^Chicken, breast.*raw/], ['egg', /^Egg, whole, raw/], ['milk', /^Milk, whole/], ['rice', /^Rice, white.*raw/], ['banana', /^Banana, raw/],
    ['salmon', /^Fish, salmon, Atlantic/], ['cheddar cheese', /^Cheese, Cheddar$/i], ['olive oil', /^Olive oil$/], ['pizza', /^Pizza, cheese/], ['black beans', /^Beans, black.*cooked.*without salt/],
  ])('%s', async (q, name) => {
    const [first] = await service.search(q, { limit: 3 });
    expect(first?.name).toMatch(name);
    expect(first?.id).toMatch(/^usda:\d+$/);
    expect(await service.getById(first!.id)).toEqual(first);
  });
  it('shows no labelling jargon', async () => {
    const lists = await Promise.all(['chicken breast', 'broccoli', 'milk', 'apple', 'beef', 'hummus'].map((q) => service.search(q, { limit: 50 })));
    const labels = lists.flat().flatMap((f) => f.servings.map((s) => s.label));
    expect(labels.some((l) => l === '1 standard portion')).toBe(true);
    expect(labels.filter((l) => /RACC|NLEA|NFS/.test(l))).toEqual([]);
  });
  it('has micronutrients and weighed servings, and leaves gaps unknown', async () => {
    const [spinach] = await service.search('spinach');
    expect(spinach!.nutrients.vitaminK).toBeGreaterThan(300);
    expect(spinach!.servings.some((s) => /cup/.test(s.label) && s.amount > 20 && s.amount < 40)).toBe(true);
    expect(spinach!.nutrients.addedSugars).toBeUndefined();
  });
});

describe('client and server', () => {
  it('falls through to the next source, and does not call an outage "not found"', async () => {
    const down = { id: 'usda' as const, getByBarcode: async () => { throw new Error('down'); } };
    const hit = { id: 'openfoodfacts' as const, getByBarcode: async () => foodFromOff(OFF) };
    const miss = { id: 'openfoodfacts' as const, getByBarcode: async () => null };
    expect((await createFoodData({ sources: [down, hit] }).getByBarcode(OFF.code))?.id).toBe('openfoodfacts:3017620422003');
    await expect(createFoodData({ sources: [down, miss] }).getByBarcode(OFF.code)).rejects.toThrow('down');
  });
  it('still searches when one source is down', async () => {
    const down = { id: 'usda' as const, search: async () => { throw new Error('down'); } };
    const onSourceError = vi.fn();
    expect(await createFoodData({ sources: [down, localSource(sampleFoods)], onSourceError }).search('honey')).toHaveLength(1);
    expect(onSourceError).toHaveBeenCalledOnce();
  });
  it('gives the same answers over HTTP', async () => {
    const handler = createFoodApiHandler(data, { basePath: '/api' });
    const remote = remoteFoodData({ baseUrl: 'http://x/api', fetch: ((url: string) => handler(new Request(url))) as typeof fetch });
    expect(await remote.search('chicken breast', 3)).toEqual(await data.search('chicken breast', 3));
    expect((await remote.getById(food('Honey').id))?.name).toBe('Honey');
    expect(await remote.getByBarcode('3017620422003')).toBeNull();
    expect((await handler(new Request('http://x/api/foods/search?q=a&limit=9999'))).status).toBe(400);
    expect((await handler(new Request('http://x/api/foods/%E0%A4%A'))).status).toBe(400);
  });
  it('round-trips the bundled dataset', () => {
    const f = foodFromFdc({ ...FDC_SEARCH, foodPortions: [{ amount: 1, modifier: 'cup', gramWeight: 140 }] }, 'full');
    const [back] = decodeDataset(JSON.parse(JSON.stringify(encodeDataset([f], NUTRIENT_IDS))));
    expect(back).toEqual({ ...f, servings: [{ ...f.servings[0], id: 'p0' }] });
  });
});
