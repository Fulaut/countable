import type { Measure } from '@countable/shared';
import { bestMatch, type CatalogProduct, type MatchedLine } from '../match';
import type { StoreProvider } from './types';

const p = (productId: string, name: string, priceCents: number, size?: Measure): CatalogProduct => ({
  retailer: 'practice', productId, name, priceCents, currency: 'USD', size,
});

/** Made-up products and prices, for development and tests. */
export const PRACTICE_CATALOG: readonly CatalogProduct[] = [
  p('p01', 'Yellow Onion', 79, { amount: 1, unit: 'each' }),
  p('p02', 'Garlic', 69, { amount: 1, unit: 'each' }),
  p('p03', 'Banana', 25, { amount: 1, unit: 'each' }),
  p('p04', 'Baby Spinach', 299, { amount: 5, unit: 'oz' }),
  p('p05', 'Roma Tomatoes', 45, { amount: 1, unit: 'each' }),
  p('p06', 'Lemon', 59, { amount: 1, unit: 'each' }),
  p('p07', 'Boneless Chicken Breast', 749, { amount: 1.5, unit: 'lb' }),
  p('p08', 'Boneless Chicken Thighs', 599, { amount: 1.5, unit: 'lb' }),
  p('p09', 'Salmon Fillet', 1099, { amount: 12, unit: 'oz' }),
  p('p10', 'Large Eggs, 12 count', 389, { amount: 12, unit: 'each' }),
  p('p11', 'Whole Milk', 349, { amount: 1.89, unit: 'l' }),
  p('p12', 'Plain Greek Yogurt', 549, { amount: 32, unit: 'oz' }),
  p('p13', 'Shredded Mozzarella Cheese', 329, { amount: 8, unit: 'oz' }),
  p('p14', 'Whole Wheat Bread', 319),
  p('p15', 'Brown Rice', 249, { amount: 2, unit: 'lb' }),
  p('p16', 'Canned Chickpeas', 99, { amount: 15.5, unit: 'oz' }),
  p('p17', 'Canned Diced Tomatoes', 119, { amount: 14.5, unit: 'oz' }),
  p('p18', 'Extra Virgin Olive Oil', 899, { amount: 500, unit: 'ml' }),
  p('p19', 'Rolled Oats', 399, { amount: 42, unit: 'oz' }),
  p('p20', 'Air-Popped Popcorn', 349, { amount: 5, unit: 'oz' }),
  p('p21', 'Frozen Mango Chunks', 379, { amount: 16, unit: 'oz' }),
  p('p22', 'Sparkling Water and Lime', 449),
  p('p23', 'Potato Chips', 429, { amount: 8, unit: 'oz' }),
  p('p24', 'Vanilla Ice Cream', 499, { amount: 1.4, unit: 'l' }),
  p('p25', 'Paper Towels', 799),
];

/** Works offline and never orders anything. */
export function createPracticeStore(catalog: readonly CatalogProduct[] = PRACTICE_CATALOG): StoreProvider {
  const match = (items: Parameters<NonNullable<StoreProvider['match']>>[0]): MatchedLine[] =>
    items.flatMap((item) => bestMatch(item, catalog) ?? []);
  return {
    info: {
      id: 'practice',
      name: 'Practice store',
      checkout: 'practice',
      cta: 'Finish practice order',
      note: 'Products and prices are made up. Nothing is ordered or paid for.',
    },
    async match(items) {
      return match(items);
    },
    async createHandoff(items) {
      const found = new Set(match(items).map((line) => line.itemId));
      return {
        retailer: 'Practice store',
        url: 'countable://practice-order',
        unmatchedItemIds: items.filter((i) => !found.has(i.id)).map((i) => i.id),
      };
    },
  };
}
