import type { FridgeItem, Recipe, RecipeRequest } from '@countable/shared';
import { buildRecipe, type Built, type Problem } from '../core/build';
import { daysLeft, localDay } from '../core/fridge';
import { foodLookup } from '../core/match';
import type { DraftRecipe, RecipeFoods } from '../types';
import { isSound, makeId, ModelOutputError, type RecipeModel } from './output';
import { SYSTEM, usableItems, userPrompt } from './prompt';

export interface SuggestDeps {
  model: RecipeModel;
  foods: RecipeFoods;
  now?: () => Date;
  newId?: () => string;
}

/** No recipe passed the checks. `reasons` is for logs, since it can hold health data; do not show it. */
export class NoRecipeError extends Error {
  readonly code = 'no_match';
  constructor(readonly reasons: Problem[]) {
    super('No recipe passed the checks');
  }
}

export const ROUNDS = 2;

/** Short ids are cheaper for the model and easier for it to copy correctly. */
export function shortIds(items: FridgeItem[]) {
  const real = new Map(items.map((i, n) => [`f${n + 1}`, i.id]));
  return {
    shown: items.map((i, n) => ({ ...i, id: `f${n + 1}` })),
    restore: (d: DraftRecipe): DraftRecipe =>
      ({ ...d, ingredients: d.ingredients.map((i) => ({ ...i, fridgeItemId: real.get(i.fridgeItemId ?? '') ?? null })) }),
  };
}

/** Asks the model for recipes, checks each one, and asks once more to replace those that failed. */
export async function suggestRecipes(req: RecipeRequest, deps: SuggestDeps, signal?: AbortSignal): Promise<Recipe[]> {
  const now = deps.now?.() ?? new Date();
  const today = req.today ?? localDay(now);
  const wanted = req.count ?? 3;
  const items = usableItems(req, today);
  const { shown, restore } = shortIds(items);
  const foods = foodLookup(deps.foods, signal);

  const good: Built[] = [];
  const fallback: Built[] = [];
  let problems: Problem[] = [];
  const all: Problem[] = [];
  for (let round = 1; round <= ROUNDS && good.length < wanted; round++) {
    const missing = wanted - good.length;
    let drafts;
    try {
      drafts = await deps.model({
        system: SYSTEM, signal,
        prompt: userPrompt(req, shown, today, missing, good.map((g) => g.recipe.title), problems),
        ask: {
          slots: [], count: missing, meal: req.meal, items: shown, preferences: req.preferences,
          maxMinutes: req.maxMinutes, maxToBuy: req.maxMissingIngredients,
          skip: [...good.map((g) => g.recipe.title), ...all.map((p) => p.title)],
        },
      });
    } catch (e) {
      // A good recipe from round one is worth more than an error from round two.
      if (good.length + fallback.length > 0 && !signal?.aborted) break;
      if (e instanceof ModelOutputError && round < ROUNDS) continue;
      throw e;
    }
    const built = await Promise.all(drafts.filter(isSound).slice(0, missing).map((d) => buildRecipe(
      restore(d), req, items, foods, { id: (deps.newId ?? makeId)(), createdAt: now.toISOString() },
    )));
    problems = built.flatMap((b) => b.problems);
    all.push(...problems);
    good.push(...built.filter((b) => b.problems.length === 0));
    fallback.push(...built.filter((b) => b.problems.length > 0 && b.problems.every((p) => !p.hard)));
  }

  const energy = (b: Built) => b.recipe.nutrientsPerServing.energy ?? 0;
  fallback.sort((a, b) => energy(a) - energy(b));
  const picked = [...good, ...fallback.slice(0, wanted - good.length)].map((b) => b.recipe);
  if (!picked.length) throw new NoRecipeError(all);

  const expiring = new Set(items.filter((i) => i.location !== 'freezer' && (daysLeft(i, today) ?? 99) <= 3).map((i) => i.id));
  const rank = (r: Recipe) => new Set(r.ingredients.flatMap((i) => (i.fridgeItemId && expiring.has(i.fridgeItemId) ? [i.fridgeItemId] : []))).size * 2
    - r.ingredients.filter((i) => !i.inFridge).length;
  return picked.sort((a, b) => rank(b) - rank(a));
}
