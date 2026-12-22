import type { GroceryService, ShoppingListItem } from '@countable/shared';
import { cravingSwaps } from './cravings';
import { addMissing, addMissingFromPlan, toBuyItems } from './list';
import type { MatchedLine } from './match';
import { parsePostalCode } from './protocol';
import { GroceryError, type NearbyStore, type StoreInfo, type StoreOptions, type StoreProvider } from './providers/types';

export interface CountableGroceryService extends GroceryService {
  stores: StoreInfo[];
  /** Matched products, or undefined when the store matches on its own page. */
  match(
    list: ShoppingListItem[], options?: StoreOptions & { retailer?: string },
  ): Promise<MatchedLine[] | undefined>;
  /** Shops near a postal code, or undefined when the store has none to offer or the code is incomplete. */
  nearbyStores(options: StoreOptions & { retailer?: string }): Promise<NearbyStore[] | undefined>;
}

/** The first provider is the default store. `retailer` is a provider id. */
export function createGroceryService(providers: readonly [StoreProvider, ...StoreProvider[]]): CountableGroceryService {
  const pick = (id?: string): StoreProvider => {
    const provider = id === undefined ? providers[0] : providers.find((s) => s.info.id === id);
    if (!provider) throw new GroceryError('unknown-store', 'That store is not available. Choose another one.');
    return provider;
  };

  return {
    stores: providers.map((s) => s.info),
    addMissing,
    addMissingFromPlan,
    cravingSwaps,
    async match(list, options) {
      return pick(options?.retailer).match?.(toBuyItems(list), options);
    },
    async nearbyStores(options) {
      const place = parsePostalCode(options.postalCode ?? '');
      return place && pick(options.retailer).nearbyStores?.({ ...options, postalCode: place.postalCode });
    },
    async createHandoff(list, options) {
      const provider = pick(options?.retailer);
      const items = toBuyItems(list);
      if (!items.length) throw new GroceryError('empty-list', 'There is nothing left to buy on this list.');
      return provider.createHandoff(items, options);
    },
  };
}
