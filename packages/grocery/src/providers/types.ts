import type { CheckoutHandoff, RequestOptions, ShoppingListItem } from '@countable/shared';
import type { MatchedLine } from '../match';

export interface StoreInfo {
  id: string;
  name: string;
  /** 'store': the person pays on the store's own page. 'practice': nothing is ordered. */
  checkout: 'store' | 'practice';
  /** Button text. Some stores, Instacart included, dictate it. */
  cta: string;
  /** One line on what happens next, shown above the button. */
  note: string;
}

export interface StoreOptions extends RequestOptions {
  postalCode?: string;
}

export interface NearbyStore {
  id: string;
  name: string;
}

/** One place to shop. Add a store by writing one of these and passing it to createGroceryService. */
export interface StoreProvider {
  info: StoreInfo;
  /** Only for stores whose catalogue we can search. Others match on their own page. */
  match?(items: ShoppingListItem[], options?: StoreOptions): Promise<MatchedLine[]>;
  /** Shops near a postal code. Only for services that cover several. */
  nearbyStores?(options: StoreOptions & { postalCode: string }): Promise<NearbyStore[]>;
  createHandoff(items: ShoppingListItem[], options?: StoreOptions): Promise<CheckoutHandoff>;
}

export type GroceryErrorCode = 'empty-list' | 'unknown-store' | 'store-unavailable';

/** `message` is written for the person using the app. */
export class GroceryError extends Error {
  readonly code: GroceryErrorCode;
  constructor(code: GroceryErrorCode, message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = 'GroceryError';
    this.code = code;
  }
}
