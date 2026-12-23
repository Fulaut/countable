import { MEALS } from '@countable/shared';
import { z } from 'zod';
import { isDay } from '../core/fridge';
import type { RecipeErrorCode } from '../client';
import { ModelOutputError } from './output';
import type { PhotoModel } from './photo';
import { planDay } from './plan';
import { NoRecipeError, suggestRecipes, type SuggestDeps } from './suggest';

const text = (max: number) => z.string().trim().min(1).max(max);
const list = z.array(text(60)).max(50);
const num = z.number().finite();
const day = z.string().refine(isDay);

const measure = z.object({ amount: num.positive(), unit: z.enum(['g', 'kg', 'ml', 'l', 'oz', 'lb', 'tsp', 'tbsp', 'cup', 'each']) });
const common = {
  fridge: z.array(z.object({
    id: text(100),
    name: text(100),
    quantity: measure.optional(),
    foodId: text(200).optional(),
    location: z.enum(['fridge', 'freezer', 'pantry']),
    expiresOn: day.optional(),
    addedAt: z.string().max(40),
  })).max(300),
  preferences: z.object({ diet: z.enum(['omnivore', 'pescatarian', 'vegetarian', 'vegan']), allergies: list, dislikes: list, cravings: list }),
  note: z.string().trim().max(300).optional(),
};
const nutrients = z.record(z.string(), num);
const target = z.object({ min: num.min(0).optional(), max: num.min(0).optional() });
const Suggest = z.object({
  ...common,
  servings: num.int().min(1).max(12),
  today: day.optional(),
  maxMinutes: num.min(5).max(600).optional(),
  remainingToday: nutrients.optional(),
  maxMissingIngredients: num.int().min(0).max(20).optional(),
  count: num.int().min(1).max(5).optional(),
  meal: z.enum(MEALS).optional(),
  mealsLeft: num.int().min(1).max(6).optional(),
});
const Plan = z.object({
  ...common,
  day,
  goal: z.object({
    direction: z.enum(['lose', 'maintain', 'gain']),
    weeklyRateKg: num,
    targetWeightKg: num.optional(),
    targets: z.object({ energy: target.refine((t) => (t.max ?? t.min ?? 0) >= 800 && (t.max ?? t.min ?? 0) <= 8000) }).catchall(target),
  }),
  eaten: nutrients.optional(),
  slots: z.array(z.enum(MEALS)).max(8).optional(),
  keep: z.array(z.object({
    id: text(100), meal: z.enum(MEALS), servings: num.positive().max(20),
    loggedAt: z.string().max(40).optional(), listedAt: z.string().max(40).optional(),
    recipe: z.object({
      id: text(100), title: text(300), summary: z.string().max(1000), servings: num.positive(), prepMinutes: num, cookMinutes: num,
      ingredients: z.array(z.object({
        name: text(200), quantity: measure, grams: num.optional(), foodId: text(200).optional(), fridgeItemId: text(100).optional(),
        inFridge: z.boolean(), optional: z.boolean().optional(),
      })).max(60),
      steps: z.array(z.string().max(2000)).max(60),
      nutrientsPerServing: nutrients, nutritionBasis: z.enum(['calculated', 'estimated']), createdAt: z.string().max(40),
      warnings: z.array(z.string().max(1000)).max(20).optional(),
    }),
  })).max(8).optional(),
  avoidTitles: z.array(text(300)).max(50).optional(),
  maxMinutesPerMeal: num.min(5).max(600).optional(),
});

const Photo = z.object({
  photo: z.object({
    base64: z.string().min(100).max(5_000_000).regex(/^[A-Za-z0-9+/]+={0,2}$/),
    mediaType: z.enum(['image/jpeg', 'image/png', 'image/webp']),
  }),
});

export interface HandlerDeps extends SuggestDeps {
  /** Turns on POST /recipes/photo. The photo goes to this model and is not stored here. */
  photoModel?: PhotoModel;
  /** Who is asking, or null to refuse. Required, because every call costs money. */
  authorize: (request: Request) => Promise<{ userId: string } | null>;
  /** Return false when this person has asked too often. */
  allow?: (userId: string) => Promise<boolean>;
  onError?: (error: unknown) => void;
}

const MAX_BODY = 100_000;
const MAX_PHOTO_BODY = 5_100_000;

const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
const fail = (status: number, error: RecipeErrorCode) => reply(status, { error });

/** POST /recipes/generate, /recipes/plan and /recipes/photo as a standard Request to Response function, for any server that speaks fetch. */
export function createRecipeHandler(deps: HandlerDeps): (request: Request) => Promise<Response> {
  return async (request) => {
    const path = /\/recipes\/(?:generate|plan|photo)$/.exec(new URL(request.url).pathname)?.[0];
    if (!path || (path === '/recipes/photo' && !deps.photoModel)) return fail(404, 'bad_request');
    if (request.method !== 'POST') return fail(405, 'bad_request');
    try {
      const user = await deps.authorize(request);
      if (!user) return fail(401, 'signed_out');
      if (deps.allow && !(await deps.allow(user.userId))) return fail(429, 'too_many');
      const maxBody = path === '/recipes/photo' ? MAX_PHOTO_BODY : MAX_BODY;
      if (Number(request.headers.get('content-length') ?? 0) > maxBody) return fail(413, 'bad_request');
      const raw = await request.text();
      if (raw.length > maxBody) return fail(413, 'bad_request');
      let json: unknown;
      try {
        json = JSON.parse(raw);
      } catch {
        return fail(400, 'bad_request');
      }
      if (path === '/recipes/photo') {
        const parsed = Photo.safeParse(json);
        return parsed.success ? reply(200, { foods: await deps.photoModel!(parsed.data.photo, { signal: request.signal }) }) : fail(400, 'bad_request');
      }
      if (path === '/recipes/plan') {
        const parsed = Plan.safeParse(json);
        return parsed.success ? reply(200, { plan: await planDay(parsed.data, deps, request.signal) }) : fail(400, 'bad_request');
      }
      const parsed = Suggest.safeParse(json);
      return parsed.success ? reply(200, { recipes: await suggestRecipes(parsed.data, deps, request.signal) }) : fail(400, 'bad_request');
    } catch (e) {
      deps.onError?.(e);
      if (e instanceof NoRecipeError) return fail(422, 'no_match');
      return fail(e instanceof ModelOutputError ? 502 : 503, 'unavailable');
    }
  };
}
