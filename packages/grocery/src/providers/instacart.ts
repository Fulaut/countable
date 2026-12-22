import { toBuy } from '../measure';
import { isInstacartUrl, type HandoffRequest, type HandoffResponse, type StoresResponse } from '../protocol';
import { GroceryError, type StoreProvider } from './types';

export interface InstacartOptions {
  /** Where our server runs createInstacartHandler. The app calls /handoff and /stores under it. */
  endpoint: string;
  /** Sent with each request, such as the person's sign-in token. */
  headers?: () => Record<string, string> | Promise<Record<string, string>>;
  title?: string;
  fetch?: typeof fetch;
}

export function createInstacartStore({
  endpoint, headers, title = 'My grocery list', fetch: request = (...args) => fetch(...args),
}: InstacartOptions): StoreProvider {
  const call = async (path: string, init: RequestInit): Promise<unknown> => {
    const response = await request(`${endpoint.replace(/\/$/, '')}/${path}`, {
      ...init,
      headers: { 'Content-Type': 'application/json', ...(await headers?.()) },
    });
    if (!response.ok) throw new Error(`Grocery server answered ${response.status}`);
    return response.json();
  };

  return {
    info: {
      id: 'instacart',
      name: 'Instacart',
      checkout: 'store',
      cta: 'Shop on Instacart',
      note: 'Your list opens on Instacart. Choose a store that offers pickup, pick a time and pay there. You can stay out of the aisles.',
    },
    async nearbyStores({ postalCode, signal }) {
      const answer = await call(`stores?postalCode=${encodeURIComponent(postalCode)}`, { signal });
      return (answer as Partial<StoresResponse> | null)?.stores ?? [];
    },
    async createHandoff(items, options) {
      const body: HandoffRequest = {
        title,
        items: items.map((item) => ({
          name: item.name,
          quantity: item.quantity && toBuy(item.quantity),
          barcode: item.product?.barcode,
        })),
      };
      let url: unknown;
      try {
        const answer = await call('handoff', { method: 'POST', body: JSON.stringify(body), signal: options?.signal });
        url = (answer as Partial<HandoffResponse> | null)?.url;
        if (!isInstacartUrl(url)) throw new Error('Hand-off returned an unexpected link');
      } catch (cause) {
        if (options?.signal?.aborted) throw cause;
        throw new GroceryError(
          'store-unavailable', 'Instacart could not be reached. Your list is safe. Try again in a moment.', { cause },
        );
      }
      // Instacart does its own matching and doesn't report misses, so there are none to pass on.
      return { retailer: 'Instacart', url, unmatchedItemIds: [] };
    },
  };
}
