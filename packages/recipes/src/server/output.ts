import type { FridgeItem, FoodPreferences, Meal } from '@countable/shared';
import type { DraftRecipe } from '../types';

export interface ModelCall {
  system: string;
  prompt: string;
  signal?: AbortSignal;
  /** The same request as data, for models that are not language models. */
  ask: {
    /** Slots of a day plan, or empty for loose suggestions. */
    slots: { id: string; meal: Meal; energy: number; protein?: number }[];
    count: number;
    meal?: Meal;
    items: FridgeItem[];
    preferences: FoodPreferences;
    maxMinutes?: number;
    maxToBuy?: number;
    /** Titles already used, unwanted or turned down. */
    skip: string[];
  };
}
/** Swap this for a fake in tests, for sample recipes, or for another provider. */
export type RecipeModel = (call: ModelCall) => Promise<DraftRecipe[]>;

/** The model answered, but not with anything usable. Trying again can work. */
export class ModelOutputError extends Error {}

/** Rules a JSON schema for the model cannot carry. */
export const isSound = (r: DraftRecipe) =>
  r.title.trim() !== '' && r.steps.length > 0 && r.ingredients.length > 0
  && r.prepMinutes >= 0 && r.cookMinutes >= 0
  && r.ingredients.every((i) => i.name.trim() !== '' && i.amount > 0 && i.grams > 0 && i.grams < 20_000);

/** Hermes on phones has no crypto.randomUUID. These ids only need to be unique, not secret. */
export const makeId = () => globalThis.crypto?.randomUUID?.()
  ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}${Math.random().toString(36).slice(2, 10)}`;
