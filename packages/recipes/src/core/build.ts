import {
  NUTRIENT_IDS, scaleNutrients,
  type FoodPreferences, type MeasureUnit, type FridgeItem, type NutrientProfile, type Recipe, type RecipeIngredient, type RecipeRequest,
} from '@countable/shared';
import type { DetailedFood, DraftIngredient, DraftRecipe } from '../types';
import { checkRecipe, matchesAny } from './diet';
import type { FoodLookup } from './match';
import { phrase } from './text';
import { amountFor, convert, tidy } from './units';

/** Assumed to be in every kitchen, so never on a shopping list. */
const STAPLES: Record<string, NutrientProfile | null> = {
  water: { energy: 0, protein: 0, carbs: 0, fat: 0, sodium: 0 },
  salt: { energy: 0, protein: 0, carbs: 0, fat: 0, sodium: 38_758 },
  'black pepper': null,
  pepper: null,
};
export const STAPLE_NAMES = ['water', 'salt', 'black pepper'];
const stapleOf = (name: string) => {
  const p = phrase(name).trim().replace(/^(cold|warm|hot|boiling|ice|sea|kosher|table|ground|freshly ground|fresh) /, '');
  return p in STAPLES ? p : null;
};

export interface CalorieLimit {
  /** Most calories one serving should have, or null when no target was given. */
  max: number | null;
  /** Calories actually left today; can be negative. */
  left: number | null;
}

const LIGHTEST_MEAL = 250;

export function calorieLimit(req: Pick<RecipeRequest, 'remainingToday' | 'meal' | 'mealsLeft'>): CalorieLimit {
  const left = req.remainingToday?.energy;
  if (left === undefined) return { max: null, left: null };
  const share = left / Math.max(1, req.mealsLeft ?? 1);
  // Even with nothing left, suggest something light and say so. Never suggest skipping food.
  return { max: Math.round(Math.max(LIGHTEST_MEAL, req.meal === 'snacks' ? Math.min(share, 300) : share)), left: Math.round(left) };
}

export interface Problem {
  title: string;
  reason: string;
  /** A hard problem means the recipe is never shown; a soft one is shown with a warning if nothing better comes. */
  hard: boolean;
}

export interface Built { recipe: Recipe; problems: Problem[] }

/** Amount left of each fridge item, in its own unit; undefined when unknown. */
export type Stock = Map<string, number | undefined>;
export const stockOf = (fridge: FridgeItem[]): Stock => new Map(fridge.map((i) => [i.id, i.quantity?.amount]));

/** A draft with its foods looked up and its allergy and diet checks done. */
export interface Prepared {
  draft: DraftRecipe;
  rows: Resolved[];
  servings: number;
  problems: Problem[];
  warnings: string[];
}

export async function prepareRecipe(
  draft: DraftRecipe, req: { preferences: FoodPreferences; servings: number; maxMinutes?: number }, fridge: FridgeItem[], foods: FoodLookup,
): Promise<Prepared> {
  const problems: Problem[] = [];
  const warnings: string[] = [];
  const hard = (reason: string) => problems.push({ title: draft.title, reason, hard: true });
  const rows = await Promise.all(draft.ingredients.map((d) => resolve(d, fridge, foods)));

  const check = checkRecipe(
    rows.map((r) => ({ names: [r.draft.name, r.draft.foodName, ...(r.item ? [r.item.name] : [])], food: r.food })),
    [draft.title, draft.summary, ...draft.steps],
    req.preferences,
  );
  for (const v of check.violations) hard(`${v.ingredient}: ${v.reason}`);
  const labels = [...new Set(check.checkLabel.map((c) => c.ingredient))];
  if (labels.length) warnings.push(`Read the label before using: ${labels.join(', ')}.`);

  const minutes = draft.prepMinutes + draft.cookMinutes;
  if (req.maxMinutes !== undefined && minutes > req.maxMinutes) hard(`takes ${minutes} minutes, the limit is ${req.maxMinutes}`);

  const { unknown, unknownShare } = totalNutrients(rows);
  if (unknown.length) {
    const list = unknown.join(', ');
    if (unknownShare > 0.1) hard(`no nutrition data found for ${list}; use a plainer foodName or another ingredient`);
    warnings.push(`Nutrition does not include: ${list}.`);
  }
  return { draft, rows, servings: req.servings, problems, warnings };
}

export const perServing = (p: Prepared): NutrientProfile => scaleNutrients(totalNutrients(p.rows).nutrients, 1 / p.servings);

/** Amounts a person can measure: 5 g steps, quarter spoons and cups. */
function roundFor(amount: number, unit: MeasureUnit): number {
  const step = unit === 'g' || unit === 'ml' ? (amount < 20 ? 1 : 5) : ['tsp', 'tbsp', 'cup'].includes(unit) ? 0.25 : 0.05;
  return Math.max(step, Math.round(amount / step) * step);
}

/** The same dish in a different size, with countable things kept to halves or wholes. */
export function resize(p: Prepared, factor: number): Prepared {
  if (factor === 1) return p;
  return {
    ...p,
    rows: p.rows.map((r) => {
      let amount = r.draft.amount * factor;
      if (r.draft.unit === 'each') amount = Math.max(0.5, amount < 3 ? Math.round(amount * 2) / 2 : Math.round(amount));
      else amount = roundFor(amount, r.draft.unit);
      const f = amount / r.draft.amount;
      return { ...r, draft: { ...r.draft, amount }, grams: r.grams * f, value: r.value === null ? null : r.value * f };
    }),
  };
}

/** Takes the ingredients from `stock`, which it changes, and lists the rest as missing. */
export function finishRecipe(p: Prepared, preferences: FoodPreferences, stock: Stock, meta: { id: string; createdAt: string }): Built {
  const { draft } = p;
  const problems = [...p.problems];
  const warnings = [...p.warnings];
  const unsure: string[] = [];
  const ingredients = p.rows.flatMap((r) => split(r, stock, unsure));
  if (unsure.length) warnings.push(`Check you have enough: ${unsure.join(', ')}.`);
  for (const i of ingredients) {
    if (!i.inFridge && matchesAny(i.name, preferences.cravings)) {
      problems.push({ title: draft.title, reason: `asks the person to buy ${i.name}, which they want help avoiding`, hard: true });
    }
  }
  return {
    problems,
    recipe: {
      id: meta.id,
      title: draft.title,
      summary: draft.summary,
      servings: p.servings,
      prepMinutes: draft.prepMinutes,
      cookMinutes: draft.cookMinutes,
      ingredients,
      steps: draft.steps,
      nutrientsPerServing: perServing(p),
      nutritionBasis: totalNutrients(p.rows).unknown.length || p.rows.some((r) => r.estimated) ? 'estimated' : 'calculated',
      createdAt: meta.createdAt,
      ...(warnings.length ? { warnings } : {}),
    },
  };
}

/** A single suggestion: checked, with the limits that apply to one recipe on its own. */
export async function buildRecipe(
  draft: DraftRecipe, req: RecipeRequest, fridge: FridgeItem[], foods: FoodLookup, meta: { id: string; createdAt: string },
): Promise<Built> {
  const built = finishRecipe(await prepareRecipe(draft, req, fridge, foods), req.preferences, stockOf(fridge), meta);
  const { recipe, problems } = built;
  const warn = (text: string) => { recipe.warnings = [...(recipe.warnings ?? []), text]; };

  const toBuy = recipe.ingredients.filter((i) => !i.inFridge);
  if (req.maxMissingIngredients !== undefined && toBuy.length > req.maxMissingIngredients) {
    problems.push({
      title: draft.title, hard: true,
      reason: `needs ${toBuy.length} bought ingredients (${toBuy.map((i) => i.name).join(', ')}), the limit is ${req.maxMissingIngredients}`,
    });
  }
  const energy = recipe.nutrientsPerServing.energy ?? 0;
  const { max, left } = calorieLimit(req);
  const over = left === null ? 0 : Math.round(energy - Math.max(left, 0));
  if (max !== null && energy > max * 1.1) {
    problems.push({ title: draft.title, reason: `has ${Math.round(energy)} kcal per serving, the limit is ${max}`, hard: false });
    if (over <= 0) warn(`One serving is about ${Math.round(energy)} kcal, more than this meal's share of the day.`);
  }
  if (over > 0) warn(`One serving is about ${over} kcal over what is left today.`);
  return built;
}

export interface Resolved {
  draft: DraftIngredient;
  item?: FridgeItem;
  staple: string | null;
  food: DetailedFood | null;
  /** In the food's basis (g or ml); null without a food. */
  value: number | null;
  grams: number;
  estimated: boolean;
}

async function resolve(draft: DraftIngredient, fridge: FridgeItem[], foods: FoodLookup): Promise<Resolved> {
  const item = fridge.find((i) => i.id === draft.fridgeItemId) ?? fridge.find((i) => phrase(i.name) === phrase(draft.name));
  const staple = item ? null : stapleOf(draft.name);
  // The fridge item's own food record wins: it is what the person will actually eat.
  let food: DetailedFood | null = item?.foodId ? await foods.byId(item.foodId) : null;
  if (food && food.nutrients.energy === undefined) food = null;
  if (!food && !(staple && STAPLES[staple])) food = (await foods.byName(draft.foodName)) ?? (await foods.byName(draft.name));
  const measure = { amount: draft.amount, unit: draft.unit };
  const known = food ? amountFor(measure, draft.name, food) : null;
  const byScale = convert(measure, 'g');
  const grams = byScale ?? (food?.basis === 'g' && known ? known.value : draft.grams);
  return {
    draft, item, staple, food, grams,
    value: food ? known?.value ?? draft.grams : null,
    estimated: !!food && !known?.exact,
  };
}

function split(r: Resolved, stock: Stock, unsure: string[]): RecipeIngredient[] {
  const { draft, item, food } = r;
  const base = {
    name: draft.name,
    ...(food ? { foodId: food.id } : {}),
    ...(draft.optional ? { optional: true } : {}),
  };
  const row = (amount: number, share: number, inFridge: boolean): RecipeIngredient => ({
    ...base,
    quantity: { amount: tidy(amount), unit: draft.unit },
    grams: tidy(r.grams * share),
    inFridge,
    ...(inFridge && item ? { fridgeItemId: item.id } : {}),
  });
  if (r.staple) return [row(draft.amount, 1, true)];
  if (!item) return [row(draft.amount, 1, false)];

  const have = stock.get(item.id);
  if (!item.quantity || have === undefined) return [row(draft.amount, 1, true)];
  const unit = item.quantity.unit;
  let need = convert({ amount: draft.amount, unit: draft.unit }, unit);
  if (need === null) {
    // Compare "2 cups" with "500 g", or "300 g" with "2 each", through the food's weight.
    const one = food ? amountFor({ amount: 1, unit }, item.name, food) : null;
    if (one && r.value !== null) need = r.value / one.value;
  }
  if (need === null) {
    unsure.push(item.name);
    return [row(draft.amount, 1, true)];
  }
  stock.set(item.id, Math.max(0, have - need));
  // A few percent short is not worth a shopping trip.
  if (need <= have * 1.05) return [row(draft.amount, 1, true)];
  const share = have / need;
  if (share < 0.05) return [row(draft.amount, 1, false)];
  // Whole things are bought whole: 1.5 eggs short means 2 eggs.
  const missing = draft.amount * (1 - share);
  const buy = draft.unit === 'each' ? Math.ceil(missing - 0.01) : missing;
  return [row(draft.amount * share, share, true), { ...row(buy, 1 - share, false) }];
}

function totalNutrients(rows: Resolved[]) {
  const weight = rows.reduce((n, r) => n + (r.staple === 'water' ? 0 : r.grams), 0) || 1;
  const nutrients: NutrientProfile = {};
  const silent: Partial<Record<string, number>> = {};
  const unknown: string[] = [];
  let unknownWeight = 0;
  for (const r of rows) {
    const profile = r.food && r.value !== null
      ? scaleNutrients(r.food.nutrients, r.value / 100)
      : r.staple && STAPLES[r.staple] ? scaleNutrients(STAPLES[r.staple]!, r.grams / 100) : null;
    if (!profile) {
      // Pepper without a record is nothing worth reporting.
      if (!r.staple) {
        unknown.push(r.draft.name);
        unknownWeight += r.grams;
      }
      continue;
    }
    for (const id of NUTRIENT_IDS) {
      const v = profile[id];
      if (v !== undefined) nutrients[id] = (nutrients[id] ?? 0) + v;
      else if (!r.staple) silent[id] = (silent[id] ?? 0) + r.grams;
    }
  }
  // A total that leaves out more than a tenth of the dish would mislead, so report it as unknown.
  for (const id of NUTRIENT_IDS) {
    if (((silent[id] ?? 0) + unknownWeight) / weight > 0.1) delete nutrients[id];
  }
  return { nutrients, unknown, unknownShare: unknownWeight / weight };
}
