import {
  createPracticeRecipeService, createRecipeServiceWithModel, draftFormat, ModelOutputError, parseDrafts, PHOTO_PROMPT, readSeen,
  RecipeError, seenFormat, type PhotoModel, type RecipeModel,
} from '@countable/recipes';
import type { RecipeService } from '@countable/shared';
import { create } from 'zustand';
import { foodData } from './index';

/**
 * Where recipes come from. Inside a Claude artifact the page may ask Claude on the viewer's own
 * account, with their consent. Everywhere else there is no AI server yet, so sample recipes stand in.
 */
interface Sample {
  json(input: string, options: { signal?: AbortSignal; cache: false; images?: Blob[] }): Promise<unknown>;
  limits(): Promise<{ images?: unknown }>;
}
type SampleError = { code?: string };

/** After these the page can't use Claude again until it is reloaded. */
const GONE = new Set(['not_granted', 'sampling_disabled', 'not_declared', 'capability_disabled', 'capability_removed']);
class NoClaude extends Error {}

const practice = createPracticeRecipeService(foodData);

async function ask(sample: Sample, input: string, options: { signal?: AbortSignal; images?: Blob[] }): Promise<unknown> {
  try {
    return await sample.json(input, { ...options, cache: false });
  } catch (e) {
    const code = (e as SampleError | null)?.code ?? '';
    if (GONE.has(code)) throw new NoClaude(code);
    if (code === 'invalid_json' || code === 'empty_completion') throw new ModelOutputError(code);
    if (code === 'rate_limited') throw new RecipeError('too_many');
    if (code === 'session_expired') throw new RecipeError('signed_out');
    throw new RecipeError('unavailable');
  }
}

const model = (sample: Sample): RecipeModel => async ({ system, prompt, signal }) =>
  parseDrafts(await ask(sample, `${system}\n\n${draftFormat()}\n\nThe request:\n${prompt}`, { signal }));

const photoModel = (sample: Sample): PhotoModel => async ({ base64, mediaType }, o) => {
  const image = new Blob([Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))], { type: mediaType });
  return readSeen(await ask(sample, `${PHOTO_PROMPT}\n\n${seenFormat()}`, { signal: o?.signal, images: [image] }));
};

function withFallback(ai: RecipeService): RecipeService {
  async function attempt<T>(work: (service: RecipeService) => Promise<T>): Promise<T> {
    try {
      return await work(ai);
    } catch (e) {
      if (!(e instanceof NoClaude)) throw e;
      useRecipes.setState({ service: practice, isPractice: true });
      return work(practice);
    }
  }
  return {
    suggest: (request, o) => attempt((s) => s.suggest(request, o)),
    planDay: (request, o) => attempt((s) => s.planDay(request, o)),
  };
}

export const useRecipes = create<{
  service: RecipeService;
  isPractice: boolean;
  /** Null where no AI can look at photos. */
  readPhoto: PhotoModel | null;
}>()(() => ({ service: practice, isPractice: true, readPhoto: null }));

const host = (globalThis as { claude?: { use?: (name: string) => Promise<unknown> } }).claude;
if (host?.use) {
  host.use('sample').then(async (found) => {
    if (!found) return;
    const sample = found as Sample;
    useRecipes.setState({ service: withFallback(createRecipeServiceWithModel(foodData, model(sample))), isPractice: false });
    if ((await sample.limits()).images) useRecipes.setState({ readPhoto: photoModel(sample) });
  }).catch(() => {});
}
