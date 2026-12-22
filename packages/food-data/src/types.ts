import type { Food as SharedFood, FoodDataService, RequestOptions, Serving } from '@countable/shared';
import type { NutrientId } from './nutrients';

/** Amounts in each nutrient's unit. A missing key means "not known", never zero. */
export type NutrientProfile = Partial<Record<NutrientId, number>>;

/** "custom" is for foods the app creates itself, and for test data. */
export type FoodSourceId = 'usda' | 'openfoodfacts' | 'custom';

/** The shared Serving plus its parsed label, so that recipe amounts can be converted. */
export interface FoodServing extends Serving {
  /** How many units `amount` covers: 1 for "1 cup", 0.5 for "0.5 cup". */
  count: number;
  /** The words after the count, e.g. "cup, chopped". */
  unit: string;
}

/** The shared Food with the extra detail this package knows. Usable wherever a shared Food is. */
export interface Food extends SharedFood {
  source: FoodSourceId;
  kind: 'generic' | 'branded';
  /** Superset of the shared nutrient list. */
  nutrients: NutrientProfile;
  servings: FoodServing[];
  /** Grams per ml, when it can be derived from a volume serving. */
  densityGPerMl?: number;
  /** Declared traces ("may contain"). Undefined means unknown, as for `allergens`. */
  mayContain?: string[];
  /** Search results can lack servings and some nutrients; `getById` returns "full". */
  detail: 'summary' | 'full';
  /**
   * Amounts the source worked out from the ingredient list, kept apart from `nutrients` so they
   * are never shown or totalled as if they were declared.
   */
  estimatedNutrients?: NutrientProfile;
  /** True when the source gave no energy and it was computed from the macros (4-4-9). */
  energyFromMacros?: boolean;
  /** Show this wherever the food's data is displayed. */
  attribution: string;
}

export interface SearchOptions extends RequestOptions {
  limit?: number;
  /** Default "all": generic and branded foods, with generic foods favoured. */
  kind?: 'all' | 'generic' | 'branded';
}

/** The shared FoodDataService, returning the fuller Food. Implemented in-process and over HTTP. */
export interface FoodData extends FoodDataService {
  search(query: string, options?: number | SearchOptions): Promise<Food[]>;
  getById(id: string, options?: RequestOptions): Promise<Food | null>;
  getByBarcode(barcode: string, options?: RequestOptions): Promise<Food | null>;
}

/** A single upstream. Every method is optional because sources differ in what they do well. */
export interface FoodSource {
  id: FoodSourceId | 'remote';
  search?(query: string, options: { limit: number; kind: 'all' | 'generic' | 'branded'; signal?: AbortSignal }): Promise<Food[]>;
  getById?(id: string, options?: RequestOptions): Promise<Food | null>;
  getByBarcode?(gtin: string, options?: RequestOptions): Promise<Food | null>;
}
