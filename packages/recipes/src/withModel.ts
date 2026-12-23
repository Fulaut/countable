import type { RecipeService } from '@countable/shared';
import { z } from 'zod';
import { Draft } from './server/draft';
import { ModelOutputError, type RecipeModel } from './server/output';
import { planDay } from './server/plan';
import { suggestRecipes } from './server/suggest';
import type { DraftRecipe, RecipeFoods } from './types';

export { ModelOutputError, type RecipeModel };
export { PHOTO_PROMPT, readSeen, seenFormat } from './server/photo';

/**
 * The recipe service running where it is called, with a model you supply. For hosts that give the
 * page its own access to a model. An app with an API key must use createRecipeClient and a server.
 */
export function createRecipeServiceWithModel(foods: RecipeFoods, model: RecipeModel): RecipeService {
  return {
    suggest: (request, o) => suggestRecipes(request, { model, foods }, o?.signal),
    planDay: (request, o) => planDay(request, { model, foods }, o?.signal),
  };
}

/** The answer format in words, for models that cannot be held to a schema. */
export const draftFormat = () => `Reply with only one JSON object that matches this JSON Schema, and nothing else:\n${JSON.stringify(z.toJSONSchema(Draft))}`;

export function parseDrafts(value: unknown): DraftRecipe[] {
  const parsed = Draft.safeParse(value);
  if (!parsed.success) throw new ModelOutputError(parsed.error.message);
  return parsed.data.recipes;
}
