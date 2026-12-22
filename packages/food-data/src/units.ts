import type { Food, FoodServing } from './types';

export const MASS_G: Record<string, number> = { g: 1, kg: 1000, mg: 0.001, oz: 28.349523125, lb: 453.59237 };
export const VOLUME_ML: Record<string, number> = {
  ml: 1, cl: 10, dl: 100, l: 1000, tsp: 4.92892159375, tbsp: 14.78676478125, 'fl oz': 29.5735295625,
  cup: 236.5882365, pint: 473.176473, quart: 946.352946, gallon: 3785.411784,
};

const ALIASES: Record<string, string> = {
  gram: 'g', grams: 'g', gr: 'g', grm: 'g', kilogram: 'kg', kilograms: 'kg', kilo: 'kg', kilos: 'kg', kgs: 'kg',
  milligram: 'mg', milligrams: 'mg', ounce: 'oz', ounces: 'oz', onz: 'oz', pound: 'lb', pounds: 'lb', lbs: 'lb',
  milliliter: 'ml', milliliters: 'ml', millilitre: 'ml', millilitres: 'ml', mlt: 'ml',
  liter: 'l', liters: 'l', litre: 'l', litres: 'l', teaspoon: 'tsp', teaspoons: 'tsp', tsps: 'tsp',
  tablespoon: 'tbsp', tablespoons: 'tbsp', tbsps: 'tbsp', tbs: 'tbsp',
  'fluid ounce': 'fl oz', 'fluid ounces': 'fl oz', 'fl. oz': 'fl oz', floz: 'fl oz',
  cups: 'cup', pints: 'pint', pt: 'pint', quarts: 'quart', qt: 'quart', gallons: 'gallon', gal: 'gallon',
  cloves: 'clove', slices: 'slice', sprigs: 'sprig', stalks: 'stalk', leaves: 'leaf', pieces: 'piece', cans: 'can',
  heads: 'head', bunches: 'bunch', fillets: 'fillet', filets: 'fillet', filet: 'fillet', ears: 'ear', sticks: 'stick',
  each: '', whole: '', item: '', items: '', unit: '', units: '', serving: 'serving', servings: 'serving',
};

/** Canonical unit name. Unknown words come back lowercased, because a food may define its own units. */
export function canonicalUnit(raw: string): string {
  // Recipes distinguish T (tablespoon) from t (teaspoon).
  if (raw.trim() === 'T') return 'tbsp';
  if (raw.trim() === 't') return 'tsp';
  const u = raw.trim().toLowerCase().replace(/\.$/, '').replace(/\s+/g, ' ');
  return ALIASES[u] ?? u;
}

export interface Quantity {
  amount: number;
  /** "g", "cup", "clove", "large", or "" for a count ("2 eggs"). */
  unit: string;
}

export type Resolved =
  | {
      ok: true;
      /** Grams, or ml when the food's basis is "ml". */
      size: number;
      basis: 'g' | 'ml';
      method: 'mass' | 'volume' | 'serving' | 'density' | 'assumed-density';
      /** True when the figure rests on an assumption the person should be able to see. */
      approximate: boolean;
      serving?: FoodServing;
    }
  | { ok: false; reason: 'invalid-amount' | 'unknown-unit' | 'no-density' };

const words = (s: string) => s.toLowerCase().split(/[^a-z]+/).filter(Boolean);

/** Density from the plainest volume portion ("cup" before "cup, sliced"). */
export function densityFromServings(servings: FoodServing[]): number | undefined {
  let best: { density: number; extra: number } | undefined;
  for (const p of servings) {
    const [head = '', ...rest] = p.unit.split(/[,(]/);
    const ml = VOLUME_ML[canonicalUnit(head)];
    if (!ml || !(p.amount > 0) || !(p.count > 0)) continue;
    const extra = words(rest.join(' ')).length;
    if (!best || extra < best.extra) best = { density: p.amount / (p.count * ml), extra };
  }
  return best?.density;
}

function findPortion(food: Food, unit: string, hint: string): FoodServing | undefined {
  if (unit === 'serving') return food.servings.find((p) => /serving/i.test(p.id)) ?? food.servings[0];
  const wanted = words(unit);
  const hints = new Set(words(hint));
  const scored = food.servings.flatMap((p) => {
    const have = words(p.unit).map((w) => canonicalUnit(w) || w);
    if (unit === '') {
      // A bare count means one whole item. Never read "2 onions" as two cups or two slices.
      const size = have.includes('medium') ? 3 : have.includes('large') ? 2 : have.some((w) => /^(whole|fruit|each|item)$/.test(w)) ? 1.5 : 0;
      const named = words(food.name).some((w) => have.includes(w) || have.includes(w.replace(/s$/, '')));
      if (!size && !named) return [];
      if (have.some((w) => w in VOLUME_ML || w in MASS_G || /^(slice|ring|clove|chopped|sliced)$/.test(w))) return [];
      return [{ p, score: size + have.filter((w) => hints.has(w)).length * 5 }];
    }
    if (!wanted.every((w) => have.includes(canonicalUnit(w) || w))) return [];
    return [{ p, score: have.filter((w) => hints.has(w)).length * 5 - have.length }];
  });
  return scored.sort((a, b) => b.score - a.score)[0]?.p;
}

/**
 * Work out how much of a food a quantity is. `hint` is preparation text such as "chopped", used to
 * pick between servings ("cup, chopped" or "cup, whole"). Refuses rather than guesses when a count
 * unit has no known weight.
 */
export function resolveQuantity(food: Food, quantity: Quantity, hint = ''): Resolved {
  const { amount } = quantity;
  if (!Number.isFinite(amount) || amount < 0) return { ok: false, reason: 'invalid-amount' };
  const unit = canonicalUnit(quantity.unit);
  const { basis } = food;
  const mass = MASS_G[unit];
  const volume = VOLUME_ML[unit];

  if (mass !== undefined && basis === 'g') return { ok: true, size: amount * mass, basis, method: 'mass', approximate: false };
  if (volume !== undefined && basis === 'ml') return { ok: true, size: amount * volume, basis, method: 'volume', approximate: false };

  const portion = mass === undefined ? findPortion(food, unit, hint) : undefined;
  if (portion) {
    return { ok: true, size: (amount / portion.count) * portion.amount, basis, method: 'serving', approximate: false, serving: portion };
  }
  if (mass === undefined && volume === undefined) return { ok: false, reason: 'unknown-unit' };

  const density = food.densityGPerMl ?? densityFromServings(basis === 'g' ? food.servings : []);
  if (density) {
    const size = volume !== undefined ? amount * volume * density : (amount * mass!) / density;
    return { ok: true, size, basis, method: 'density', approximate: false };
  }
  // Foods sold by volume are drinks, sauces and the like, close enough to water to be useful.
  if (basis === 'ml') return { ok: true, size: amount * mass!, basis, method: 'assumed-density', approximate: true };
  return { ok: false, reason: 'no-density' };
}
