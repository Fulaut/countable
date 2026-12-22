import { NUTRIENT_IDS } from '@countable/shared';
import type { DayPlan, DayPlanRequest, FridgeItem, Meal, NutrientProfile, PlannedMeal } from '@countable/shared';
import { finishRecipe, perServing, prepareRecipe, resize, stockOf, type Built, type Prepared, type Problem, type Stock } from '../core/build';
import { add, balance, miss, type Portion } from '../core/balance';
import { checkRecipe } from '../core/diet';
import { foodLookup } from '../core/match';
import { convert } from '../core/units';
import type { TrackedMeal } from '../types';
import { isSound, makeId, ModelOutputError } from './output';
import { planPrompt, SYSTEM, usableItems, type Slot } from './prompt';
import { NoRecipeError, ROUNDS, shortIds, type SuggestDeps } from './suggest';

export const FULL_DAY: Meal[] = ['breakfast', 'snacks', 'lunch', 'snacks', 'dinner'];
const WEIGHT: Record<Meal, number> = { breakfast: 0.25, lunch: 0.3, dinner: 0.3, snacks: 0.075 };

type Aim = Portion & { hasProtein: boolean };

/** One number to aim for from a range, less what was already eaten. */
export function aimFor(req: Pick<DayPlanRequest, 'goal' | 'eaten'>): NutrientProfile {
  const aim: NutrientProfile = {};
  for (const id of ['energy', 'protein', 'carbs', 'fat', 'fiber'] as const) {
    const t = req.goal.targets[id];
    if (!t) continue;
    const both = t.min !== undefined && t.max !== undefined;
    const whole = id === 'protein' || id === 'fiber' ? t.min ?? t.max : both ? (t.min! + t.max!) / 2 : t.max ?? t.min;
    if (whole !== undefined) aim[id] = Math.max(0, Math.round(whole - (req.eaten?.[id] ?? 0)));
  }
  return aim;
}

/** A logged meal that is kept counts through the plan, so take it out of what was eaten. */
function eatenElsewhere({ eaten, keep = [] }: DayPlanRequest): NutrientProfile | undefined {
  if (!eaten) return undefined;
  const out = { ...eaten };
  for (const k of keep as TrackedMeal[]) {
    if (!k.loggedAt) continue;
    for (const id of NUTRIENT_IDS) {
      const had = out[id];
      if (had !== undefined) out[id] = Math.max(0, had - (k.recipe.nutrientsPerServing[id] ?? 0) * k.servings);
    }
  }
  return out;
}

interface PlanSlot extends Slot { kept?: PlannedMeal }

/** Puts kept meals in their places and shares what is left of the targets over the open ones. */
export function planSlots(meals: Meal[], keep: PlannedMeal[], aim: NutrientProfile): PlanSlot[] {
  const waiting = [...keep];
  const slots: PlanSlot[] = meals.map((meal, n) => {
    const i = waiting.findIndex((k) => k.meal === meal);
    return { id: `s${n + 1}`, meal, energy: 0, ...(i >= 0 ? { kept: waiting.splice(i, 1)[0]! } : {}) };
  });
  waiting.forEach((kept) => slots.push({ id: `s${slots.length + 1}`, meal: kept.meal, energy: 0, kept }));
  const open = slots.filter((s) => !s.kept);
  const eaten = add(slots.flatMap((s) => (s.kept ? [keptPortion(s.kept)] : [])));
  const total = open.reduce((n, s) => n + WEIGHT[s.meal], 0);
  const energy = Math.max(100 * open.length, (aim.energy ?? 0) - eaten.energy);
  const protein = Math.max(0, (aim.protein ?? 0) - eaten.protein);
  for (const s of open) {
    s.energy = (energy * WEIGHT[s.meal]) / total;
    if (protein) s.protein = (protein * WEIGHT[s.meal]) / total;
  }
  return slots;
}

const keptPortion = (k: PlannedMeal): Portion => ({
  energy: (k.recipe.nutrientsPerServing.energy ?? 0) * k.servings,
  protein: (k.recipe.nutrientsPerServing.protein ?? 0) * k.servings,
});

/** Close enough to eat by: within 5% on calories and at most 5% short on protein. */
const onTarget = (t: Portion, aim: Aim) =>
  Math.abs(t.energy / aim.energy - 1) <= 0.05 && (!aim.hasProtein || t.protein >= aim.protein * 0.95);

const portion = (p: Prepared): Portion => {
  const n = perServing(p);
  return { energy: n.energy ?? 0, protein: n.protein ?? 0 };
};

/**
 * Plans a day for one person. The model picks the dishes; their nutrients come from food data, and the
 * dishes are then resized so the day meets its targets. A second round replaces dishes that failed a
 * check, or that cannot be made to add up.
 */
export async function planDay(req: DayPlanRequest, deps: SuggestDeps, signal?: AbortSignal): Promise<DayPlan> {
  const now = deps.now?.() ?? new Date();
  const aimedFor = aimFor({ goal: req.goal, eaten: eatenElsewhere(req) });
  if (!aimedFor.energy) throw new NoRecipeError([{ title: 'The day', reason: 'has no calories left to plan', hard: true }]);
  // A meal kept from before the person added an allergy must not come back.
  const keep = (req.keep ?? []).filter((k) => !checkRecipe(
    k.recipe.ingredients.map((i) => ({ names: [i.name] })), [k.recipe.title, ...k.recipe.steps], req.preferences,
  ).violations.length);
  const slots = planSlots(req.slots?.length ? req.slots : FULL_DAY, keep, aimedFor);
  const items = usableItems(req, req.day);
  const { shown, restore } = shortIds(items);
  const foods = foodLookup(deps.foods, signal);
  const newId = deps.newId ?? makeId;
  const kept = add(keep.map(keptPortion));
  const aim: Aim = { energy: aimedFor.energy, protein: aimedFor.protein ?? 0, hasProtein: !!aimedFor.protein };
  const toFill = slots.filter((s) => !s.kept);
  const rules = { preferences: req.preferences, servings: 1, maxMinutes: req.maxMinutesPerMeal };

  const chosen = new Map<string, Prepared>();
  const all: Problem[] = [];
  let problems: Problem[] = [];
  let best: { built: Built[]; total: Portion } | null = toFill.length ? null : { built: [], total: kept };

  for (let round = 1; round <= ROUNDS && toFill.length; round++) {
    const open = toFill.filter((s) => !chosen.has(s.id));
    let drafts;
    try {
      const taken = [...keep.map((k) => k.recipe.title), ...[...chosen.values()].map((c) => c.draft.title), ...(req.avoidTitles ?? [])];
      drafts = await deps.model({
        system: SYSTEM, signal, prompt: planPrompt(req, aimedFor, open, shown, taken, problems),
        ask: {
          slots: open, count: open.length, items: shown, preferences: req.preferences, maxMinutes: req.maxMinutesPerMeal,
          skip: [...taken, ...all.map((p) => p.title)],
        },
      });
    } catch (e) {
      if (best && !signal?.aborted) break;
      if (e instanceof ModelOutputError && round < ROUNDS) continue;
      throw e;
    }
    problems = [];
    await Promise.all(open.map(async (slot) => {
      const draft = drafts.find((d) => d.slot === slot.id && isSound(d));
      if (!draft) {
        problems.push({ title: `Slot ${slot.id}`, reason: 'had no usable recipe', hard: true });
        return;
      }
      const p = await prepareRecipe(restore(draft), rules, items, foods);
      problems.push(...p.problems);
      if (!p.problems.length) chosen.set(slot.id, p);
    }));

    if (chosen.size === toFill.length) {
      const dishes = toFill.map((s) => chosen.get(s.id)!);
      const sizes = balance(dishes.map(portion), aim, kept);
      const sized = dishes.map((d, i) => resize(d, sizes[i]!));
      const stock = stockOf(items);
      keep.forEach((k) => takeFrom(stock, items, k));
      const built = sized.map((d) => finishRecipe(d, req.preferences, stock, { id: newId(), createdAt: now.toISOString() }));
      const total = add([kept, ...sized.map(portion)]);
      built.forEach((b, i) => {
        if (!b.problems.length) return;
        problems.push(...b.problems);
        chosen.delete(toFill[i]!.id);
      });
      if (!problems.length) {
        if (!best || miss(total, aim) < miss(best.total, aim)) best = { built, total };
        if (onTarget(total, aim)) break;
        problems.push({
          title: 'The whole day', hard: false,
          reason: `came to ${Math.round(total.energy)} kcal and ${Math.round(total.protein)} g protein after resizing, `
            + `the targets are ${aim.energy} kcal${aim.hasProtein ? ` and ${aim.protein} g protein` : ''}`,
        });
        // Replace the half that pulls the day furthest off, keep the rest.
        const off = (s: Slot) => {
          const x = portion(chosen.get(s.id)!);
          return Math.max(0, (aim.protein / aim.energy) * x.energy - x.protein) + Math.abs(x.energy - s.energy) / 20;
        };
        [...toFill].sort((a, b) => off(b) - off(a)).slice(0, Math.ceil(toFill.length / 2)).forEach((s) => chosen.delete(s.id));
      }
    }
    all.push(...problems);
  }

  if (!best) throw new NoRecipeError(all);
  const { built, total } = best;
  const parts: string[] = [];
  if (Math.abs(total.energy / aim.energy - 1) > 0.05) parts.push(`${Math.round(total.energy)} of ${aim.energy} kcal`);
  if (aim.hasProtein && total.protein < aim.protein * 0.95) parts.push(`${Math.round(total.protein)} of ${aim.protein} g protein`);
  return {
    id: newId(), day: req.day, aimedFor, createdAt: now.toISOString(),
    meals: slots.map((s): PlannedMeal => s.kept
      ?? { id: newId(), meal: s.meal, recipe: built[toFill.indexOf(s)]!.recipe, servings: 1 }),
    ...(parts.length ? { warnings: [`This plan misses your goal: it has ${parts.join(' and ')}.`] } : {}),
  };
}

/** Sets aside what kept meals already use, so new dishes do not count on it. */
function takeFrom(stock: Stock, items: FridgeItem[], k: PlannedMeal) {
  for (const ing of k.recipe.ingredients) {
    const item = ing.inFridge ? items.find((i) => i.id === ing.fridgeItemId) : undefined;
    const have = item && stock.get(item.id);
    if (!item?.quantity || have === undefined) continue;
    const used = convert(ing.quantity, item.quantity.unit) ?? (ing.grams ? convert({ amount: ing.grams, unit: 'g' }, item.quantity.unit) : null);
    if (used !== null) stock.set(item.id, Math.max(0, have - used));
  }
}
