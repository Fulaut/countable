import { allergensFromStatement } from '../allergens';
import { normalizeBarcode, sameBarcode } from '../barcode';
import { FoodDataError, requestJson, type Fetch } from '../http';
import { NUTRIENT_IDS, nutrientDef, toCatalogueUnit } from '../nutrients';
import type { Food, FoodSource, NutrientProfile, FoodServing } from '../types';
import { canonicalUnit, densityFromServings, MASS_G } from '../units';

export const USDA_ATTRIBUTION = 'U.S. Department of Agriculture, Agricultural Research Service. FoodData Central. fdc.nal.usda.gov';
const GENERIC = ['Foundation', 'SR Legacy', 'Survey (FNDDS)'];

/** Search results use the flat fields; food details and downloads use the nested ones. */
export interface FdcNutrient {
  nutrientId?: number;
  unitName?: string;
  value?: number;
  nutrient?: { id?: number; unitName?: string };
  amount?: number;
}

export interface FdcFood {
  fdcId: number;
  description: string;
  dataType?: string;
  foodCategory?: string | { description?: string };
  wweiaFoodCategory?: { wweiaFoodCategoryDescription?: string };
  brandedFoodCategory?: string;
  brandName?: string;
  brandOwner?: string;
  gtinUpc?: string;
  ingredients?: string;
  servingSize?: number;
  servingSizeUnit?: string;
  householdServingFullText?: string;
  foodNutrients?: FdcNutrient[];
  foodPortions?: { id?: number; amount?: number; gramWeight?: number; modifier?: string; portionDescription?: string; measureUnit?: { name?: string } }[];
}

function readNutrients(list: FdcNutrient[] = []): { nutrients: NutrientProfile; energyEstimated: boolean } {
  const byId = new Map<number, { amount: number; unit: string }>();
  for (const n of list) {
    const id = n.nutrientId ?? n.nutrient?.id;
    const amount = n.value ?? n.amount;
    const unit = n.unitName ?? n.nutrient?.unitName;
    if (id !== undefined && typeof amount === 'number' && Number.isFinite(amount) && unit) byId.set(id, { amount, unit });
  }
  const nutrients: NutrientProfile = {};
  for (const key of NUTRIENT_IDS) {
    for (const id of nutrientDef(key).fdc) {
      const hit = byId.get(id);
      const value = hit && toCatalogueUnit(key, hit.amount, hit.unit);
      if (value !== undefined) {
        nutrients[key] = value;
        break;
      }
    }
  }
  const { protein, carbs, fat } = nutrients;
  const energyEstimated = nutrients.energy === undefined && protein !== undefined && carbs !== undefined && fat !== undefined;
  if (energyEstimated) nutrients.energy = 4 * protein! + 4 * carbs! + 9 * fat! + 7 * (nutrients.alcohol ?? 0);
  return { nutrients, energyEstimated };
}

const STANDARD_PORTION = 'standard portion';
const trimNumber = (n: number) => String(Number(n.toFixed(2)));

function readServings(food: FdcFood): FoodServing[] {
  const out: FoodServing[] = [];
  if (food.servingSize && food.servingSize > 0) {
    const unit = canonicalUnit(food.servingSizeUnit ?? 'g');
    const factor = MASS_G[unit] ?? 1;
    const household = food.householdServingFullText?.trim();
    const m = household ? /^(\d+(?:\.\d+)?(?:\s*\/\s*\d+)?)\s*(.+)$/.exec(household) : null;
    const [n, d] = m ? m[1]!.split('/').map(Number) : [1];
    const amount = m ? n! / (d ?? 1) : 1;
    out.push({
      id: 'serving',
      label: household || `1 serving (${trimNumber(food.servingSize)} ${unit})`,
      count: amount > 0 ? amount : 1,
      unit: m ? m[2]!.toLowerCase() : 'serving',
      amount: food.servingSize * factor,
    });
  }
  for (const [i, p] of (food.foodPortions ?? []).entries()) {
    if (!p.gramWeight || p.gramWeight <= 0) continue;
    let count = p.amount && p.amount > 0 ? p.amount : 1;
    let unit: string;
    if (p.portionDescription) {
      // Survey foods: "1 cup, chopped". Their `modifier` is an internal code.
      if (/quantity not specified/i.test(p.portionDescription)) continue;
      const m = /^(\d+(?:\.\d+)?)\s+(.+)$/.exec(p.portionDescription);
      if (m) count = Number(m[1]);
      unit = m ? m[2]! : p.portionDescription;
    } else {
      const measure = p.measureUnit?.name && p.measureUnit.name !== 'undetermined' ? p.measureUnit.name : '';
      unit = [measure, p.modifier].filter(Boolean).join(', ');
    }
    if (!unit) continue;
    // Labelling jargon: "RACC" and "NLEA serving" are the FDA's reference portion for a food.
    // "NFS" means "not further specified".
    unit = unit
      .replace(/\s*\(\s*1?\s*(RACC|NLEA serving)\s*\)|,?\s*\(?\bNFS\b\)?/g, '')
      .replace(/\bRACC\b|\bNLEA serving\b|\bserving, NLEA\b/gi, STANDARD_PORTION)
      .trim();
    if (!unit) continue;
    out.push({ id: String(p.id ?? `p${i}`), label: `${trimNumber(count)} ${unit}`, amount: p.gramWeight, count, unit });
  }
  // Cups, slices and pieces first: they mean more to people than a reference portion.
  const isStandard = (s: FoodServing) => Number(s.unit.includes(STANDARD_PORTION));
  return out.sort((a, b) => isStandard(a) - isStandard(b));
}

/** Branded names arrive in capitals. */
const tidyName = (s: string) => (s === s.toUpperCase() ? s.toLowerCase().replace(/(^|[\s(-])[a-z]/g, (c) => c.toUpperCase()) : s);

export function foodFromFdc(raw: FdcFood, detail: 'summary' | 'full'): Food {
  const branded = raw.dataType === 'Branded' || Boolean(raw.gtinUpc);
  const { nutrients, energyEstimated } = readNutrients(raw.foodNutrients);
  const basis = branded && canonicalUnit(raw.servingSizeUnit ?? 'g') === 'ml' ? 'ml' : 'g';
  const servings = readServings(raw);
  const density = basis === 'g' ? densityFromServings(servings) : undefined;
  const category =
    typeof raw.foodCategory === 'string' ? raw.foodCategory : (raw.foodCategory?.description ?? raw.brandedFoodCategory ?? raw.wweiaFoodCategory?.wweiaFoodCategoryDescription);
  const brand = raw.brandName || raw.brandOwner;
  const barcode = raw.gtinUpc ? (normalizeBarcode(raw.gtinUpc) ?? undefined) : undefined;
  return {
    id: `usda:${raw.fdcId}`,
    source: 'usda',
    // Survey foods use "NFS" (not further specified) for the ordinary version of a food.
    name: tidyName(raw.description).replace(/, NFS$/, ''),
    kind: branded ? 'branded' : 'generic',
    ...(brand && { brand: tidyName(brand) }),
    ...(barcode && { barcode }),
    ...(category && { category }),
    basis,
    nutrients,
    servings,
    ...(density && { densityGPerMl: density }),
    ...(raw.ingredients && { ingredientsText: raw.ingredients }),
    ...allergensFromStatement(raw.ingredients),
    detail,
    ...(energyEstimated && { energyFromMacros: true }),
    attribution: USDA_ATTRIBUTION,
  };
}

export interface UsdaOptions {
  /** A data.gov key. Keep it on a server: USDA deactivates keys it finds published. */
  apiKey: string;
  fetch?: Fetch;
  baseUrl?: string;
}

export function usdaSource({ apiKey, fetch: fetchFn = fetch, baseUrl = 'https://api.nal.usda.gov/fdc/v1' }: UsdaOptions): FoodSource {
  if (!apiKey) throw new Error('usdaSource needs an apiKey');
  // In a header rather than the URL, so that it stays out of logs.
  const headers = { 'X-Api-Key': apiKey, 'Content-Type': 'application/json' };

  async function searchType(query: string, dataType: string[], pageSize: number, signal?: AbortSignal): Promise<FdcFood[]> {
    const body = JSON.stringify({ query, dataType, pageSize });
    const json = (await requestJson(fetchFn, 'USDA', `${baseUrl}/foods/search`, { method: 'POST', headers, body, signal })) as { foods?: FdcFood[] } | null;
    if (!json || !Array.isArray(json.foods)) throw new FoodDataError('USDA: unexpected search response', 'bad-response');
    return json.foods;
  }

  return {
    id: 'usda',
    async search(query, { limit, kind, signal }) {
      // Fetch extra because USDA's own order is poor for plain foods; the caller re-ranks.
      const size = Math.min(200, Math.max(50, limit * 3));
      const lists = await Promise.all([
        kind !== 'branded' ? searchType(query, GENERIC, size, signal) : [],
        kind !== 'generic' ? searchType(query, ['Branded'], size, signal) : [],
      ]);
      return lists.flat().map((f) => foodFromFdc(f, 'summary'));
    },
    async getById(id, options) {
      const fdcId = /^usda:(\d+)$/.exec(id)?.[1];
      if (!fdcId) return null;
      const json = (await requestJson(fetchFn, 'USDA', `${baseUrl}/food/${fdcId}`, { headers, signal: options?.signal })) as FdcFood | null;
      return json ? foodFromFdc(json, 'full') : null;
    },
    async getByBarcode(gtin, options) {
      // USDA stores the same code with 12, 13 or 14 digits depending on the manufacturer.
      const bare = gtin.replace(/^0+/, '');
      const forms = [...new Set([bare.padStart(12, '0'), bare.padStart(13, '0'), bare.padStart(14, '0')])];
      const foods = await searchType(forms.join(' '), ['Branded'], 25, options?.signal);
      const matches = foods.filter((f) => f.gtinUpc && sameBarcode(f.gtinUpc, gtin));
      // Older versions of a product stay listed; the highest id is the newest.
      const newest = matches.sort((a, b) => b.fdcId - a.fdcId)[0];
      return newest ? this.getById!(`usda:${newest.fdcId}`, options) : null;
    },
  };
}
