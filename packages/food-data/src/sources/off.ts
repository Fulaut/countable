import { allergensFromOffTags } from '../allergens';
import { normalizeBarcode } from '../barcode';
import { FoodDataError, RateLimiter, requestJson, type Fetch } from '../http';
import { NUTRIENT_IDS, nutrientDef, toCatalogueUnit, type NutrientId } from '../nutrients';
import type { Food, FoodSource, NutrientProfile, FoodServing } from '../types';

export const OFF_ATTRIBUTION = 'Open Food Facts (openfoodfacts.org), Open Database License';
const FIELDS = 'code,product_name,product_name_en,generic_name,brands,countries_tags,nutrition,serving_size,serving_quantity,serving_quantity_unit,ingredients_text,ingredients_text_en,allergens_tags,traces_tags';

interface OffNutrient {
  value?: number;
  value_computed?: number;
  unit?: string;
  source?: string;
}

export interface OffProduct {
  code: string;
  product_name?: string;
  product_name_en?: string;
  generic_name?: string;
  brands?: string | string[];
  countries_tags?: string[];
  nutrition?: { aggregated_set?: { preparation?: string; per?: string; nutrients?: Record<string, OffNutrient> } };
  serving_size?: string;
  serving_quantity?: number | string;
  serving_quantity_unit?: string;
  ingredients_text?: string;
  ingredients_text_en?: string;
  allergens_tags?: string[];
  traces_tags?: string[];
}

/** "1 can (355 ml)" reads well alone; a bare "39g" does not. */
function servingLabel(text: string | undefined): string {
  if (!text) return '1 serving';
  return /^\d[\d./ ]*\s+[a-z]{3,}.*\(/i.test(text) ? text : `1 serving (${text})`;
}

export function foodFromOff(p: OffProduct): Food | null {
  const code = normalizeBarcode(p.code) ?? p.code;
  const name = p.product_name_en || p.product_name || p.generic_name;
  if (!name) return null;
  const set = p.nutrition?.aggregated_set;
  // The set is normalised to 100 g or 100 ml. Anything else would be misread, so it is ignored,
  // as are values for the prepared food ("with milk"), which do not describe the product itself.
  const usable = set && (set.per === '100g' || set.per === '100ml') && set.preparation !== 'prepared' ? set : undefined;
  const reported = usable?.nutrients ?? {};
  const nutrients: NutrientProfile = {};
  const estimated: NutrientProfile = {};
  const read = (offId: string, key: NutrientId): number | undefined => {
    const n = reported[offId];
    const value = n?.value ?? n?.value_computed;
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return undefined;
    // Aggregated values are grams, except energy, which is kJ or kcal.
    const unit = n!.unit ?? (offId === 'energy-kcal' ? 'kcal' : offId.startsWith('energy') ? 'kJ' : 'g');
    const converted = toCatalogueUnit(key, value, unit);
    if (converted !== undefined && n!.source === 'estimate') {
      estimated[key] = converted;
      return undefined;
    }
    return converted;
  };
  for (const key of NUTRIENT_IDS) {
    const id = nutrientDef(key).off;
    const value = id ? read(id, key) : undefined;
    if (value !== undefined) nutrients[key] = value;
  }
  nutrients.energy ??= read('energy-kj', 'energy') ?? read('energy', 'energy');
  if (nutrients.sodium === undefined) {
    const salt = read('salt', 'sodium');
    if (salt !== undefined) nutrients.sodium = salt / 2.5;
  }
  if (nutrients.carbs === undefined) {
    const available = read('carbohydrates', 'carbs');
    // European labels leave fibre out of carbohydrates. North American labels include it, and
    // contributors copy the label's figure, so for products sold only there nothing is added.
    const countries = p.countries_tags ?? [];
    const northAmerican = countries.length > 0 && countries.every((c) => c === 'en:united-states' || c === 'en:canada');
    if (available !== undefined) nutrients.carbs = available + (northAmerican ? 0 : (nutrients.fiber ?? 0));
  }
  for (const key of NUTRIENT_IDS) if (nutrients[key] === undefined) delete nutrients[key];
  // Some contributors type 0 for everything the label does not mention. When every one of many
  // vitamins and minerals is 0, that is a blank form rather than a measurement.
  const micros = NUTRIENT_IDS.filter((k) => ['vitamins', 'minerals'].includes(nutrientDef(k).group) && nutrients[k] !== undefined);
  if (micros.length >= 8 && micros.every((k) => nutrients[k] === 0)) for (const k of micros) delete nutrients[k];

  const basis = usable?.per === '100ml' ? 'ml' : 'g';
  const servings: FoodServing[] = [];
  const quantity = Number(p.serving_quantity);
  if (quantity > 0 && (p.serving_quantity_unit ?? basis) === basis) {
    servings.push({ id: 'serving', label: servingLabel(p.serving_size), amount: quantity, count: 1, unit: 'serving' });
  }
  const brand = (Array.isArray(p.brands) ? p.brands[0] : p.brands?.split(',')[0])?.trim();
  const allergens = allergensFromOffTags(p.allergens_tags);
  const mayContain = allergensFromOffTags(p.traces_tags);
  const ingredientsText = p.ingredients_text_en || p.ingredients_text;
  return {
    id: `openfoodfacts:${code}`,
    source: 'openfoodfacts',
    name,
    kind: 'branded',
    ...(brand && { brand }),
    barcode: code,
    basis,
    nutrients,
    servings,
    ...(ingredientsText && { ingredientsText }),
    ...(allergens && { allergens }),
    ...(mayContain && { mayContain }),
    detail: 'full',
    ...(Object.keys(estimated).length && { estimatedNutrients: estimated }),
    attribution: OFF_ATTRIBUTION,
  };
}

export interface OffOptions {
  /** "AppName/Version (contact email)", which Open Food Facts asks of every client. */
  userAgent: string;
  fetch?: Fetch;
  baseUrl?: string;
}

/** Barcode lookups only: Open Food Facts allows 10 searches a minute and blocks search-as-you-type. */
export function openFoodFactsSource({ userAgent, fetch: fetchFn = fetch, baseUrl = 'https://world.openfoodfacts.org' }: OffOptions): FoodSource {
  if (!userAgent) throw new Error('openFoodFactsSource needs a userAgent');
  const limiter = new RateLimiter(15, 60_000);
  // Browsers identify themselves, and a custom header there would only force a CORS preflight.
  const headers: Record<string, string> = typeof document === 'undefined' ? { 'User-Agent': userAgent } : {};

  async function lookup(gtin: string, options?: { signal?: AbortSignal }): Promise<Food | null> {
    limiter.take('Open Food Facts');
    // Version pinned: 3.5 changed the nutrition structure, and v2 is deprecated.
    const json = (await requestJson(fetchFn, 'Open Food Facts', `${baseUrl}/api/v3.6/product/${gtin}?fields=${FIELDS}`, { headers, signal: options?.signal })) as
      | { status?: string; product?: OffProduct }
      | null;
    if (!json || json.status === 'failure') return null;
    if (!json.product) throw new FoodDataError('Open Food Facts: unexpected response', 'bad-response');
    return foodFromOff({ ...json.product, code: json.product.code || gtin });
  }
  return {
    id: 'openfoodfacts',
    getByBarcode: lookup,
    getById: async (id, options) => {
      const code = /^openfoodfacts:(\d+)$/.exec(id)?.[1];
      return code ? lookup(code, options) : null;
    },
  };
}
