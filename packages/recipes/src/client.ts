import type { DayPlan, Recipe, RecipeService } from '@countable/shared';
import type { PhotoModel, SeenFood } from './server/photo';
import { localDay } from './core/fridge';

export type RecipeErrorCode = 'bad_request' | 'signed_out' | 'too_many' | 'no_match' | 'unavailable' | 'offline';

export class RecipeError extends Error {
  constructor(readonly code: RecipeErrorCode) {
    super(code);
    this.name = 'RecipeError';
  }
}

export interface RecipeClientOptions {
  /** Address of your server, without /recipes/generate. */
  baseUrl: string;
  /** Sign-in headers for your server. Never an AI key. */
  headers?: () => Promise<Record<string, string>> | Record<string, string>;
  fetch?: typeof fetch;
}

export interface RecipeClient extends RecipeService {
  /** Names the foods in a photo. Show them for confirmation before using them. */
  recognizeFood: PhotoModel;
}

export function createRecipeClient(options: RecipeClientOptions): RecipeClient {
  async function post<T>(path: string, request: object, signal?: AbortSignal): Promise<T> {
    const headers = { 'content-type': 'application/json', ...(await options.headers?.()) };
    let res: Response;
    try {
      res = await (options.fetch ?? fetch)(options.baseUrl.replace(/\/$/, '') + path, {
        method: 'POST', headers, signal, body: JSON.stringify({ today: localDay(), ...request }),
      });
    } catch (e) {
      if (signal?.aborted) throw e;
      throw new RecipeError('offline');
    }
    const body = (await res.json().catch(() => null)) as (T & { error?: RecipeErrorCode }) | null;
    if (!res.ok || !body) throw new RecipeError(body?.error ?? 'unavailable');
    return body;
  }
  return {
    suggest: async (request, o) => (await post<{ recipes: Recipe[] }>('/recipes/generate', request, o?.signal)).recipes,
    recognizeFood: async ({ base64, mediaType }, o) =>
      (await post<{ foods: SeenFood[] }>('/recipes/photo', { photo: { base64, mediaType } }, o?.signal)).foods,
    planDay: async (request, o) => (await post<{ plan: DayPlan }>('/recipes/plan', request, o?.signal)).plan,
  };
}
