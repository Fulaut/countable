import { createFoodData, remoteFoodData, type Cache } from './client';
import { bundledFoods } from './bundled';
import type { Fetch } from './http';
import { localSource } from './sources/local';
import { openFoodFactsSource } from './sources/off';
import { usdaSource } from './sources/usda';
import type { FoodData, FoodSource } from './types';

export interface FoodDataServiceOptions {
  /** The app's own food API (see "@countable/food-data/server"), for branded search and more barcodes. */
  apiBaseUrl?: string;
  apiHeaders?: Record<string, string>;
  /** Server only. In an app this would publish the key, and USDA deactivates published keys. */
  usdaApiKey?: string;
  /** Turn on barcode lookup. Format: "AppName/Version (contact email)". */
  openFoodFactsUserAgent?: string;
  /** Persistent storage, so foods already looked up work offline. Memory by default. */
  cache?: Cache;
  fetch?: Fetch;
  onSourceError?: (source: string, error: unknown) => void;
}

/** With no options: offline search over the bundled foods, no key and no network. */
export function createFoodDataService(options: FoodDataServiceOptions = {}): FoodData {
  const { apiBaseUrl, apiHeaders, usdaApiKey, openFoodFactsUserAgent, cache, onSourceError } = options;
  // Wrapped because browsers reject a `fetch` called with the wrong `this`.
  const fetchFn: Fetch = options.fetch ?? ((input, init) => fetch(input, init));
  const sources: FoodSource[] = [localSource(bundledFoods)];
  if (apiBaseUrl) {
    const remote = remoteFoodData({ baseUrl: apiBaseUrl, fetch: fetchFn, headers: apiHeaders });
    sources.push({ id: 'remote', search: remote.search, getById: remote.getById, getByBarcode: remote.getByBarcode });
  }
  if (usdaApiKey) sources.push(usdaSource({ apiKey: usdaApiKey, fetch: fetchFn }));
  if (openFoodFactsUserAgent) sources.push(openFoodFactsSource({ userAgent: openFoodFactsUserAgent, fetch: fetchFn }));
  return createFoodData({ sources, cache, onSourceError });
}
