import type { Measure, ShoppingListItem, StoreProduct } from '@countable/shared';
import { ratio, toBuy } from './measure';
import { buyingWords } from './names';

export interface CatalogProduct extends StoreProduct {
  /** What one pack holds, so we know how many to buy. */
  size?: Measure;
}

export interface MatchedLine {
  itemId: string;
  product: CatalogProduct;
  packs: number;
}

/** Words that turn an ingredient into a different product, unless the list asks for them. */
const CHANGES_PRODUCT = new Set([
  'flavored', 'candy', 'juice', 'soup', 'sauce', 'chip', 'powder', 'cake', 'cookie', 'bar', 'drink', 'syrup',
  'seasoning', 'dried', 'canned', 'frozen', 'butter', 'oil', 'milk', 'bread', 'paste', 'pie', 'cracker', 'cereal',
]);

/** 0 to 1. Every word asked for must be in the product, so 'almond milk' never matches plain milk. */
export function scoreMatch(name: string, product: Pick<StoreProduct, 'name'>): number {
  const wanted = new Set(buyingWords(name));
  const offered = new Set(buyingWords(product.name));
  if (!wanted.size || [...wanted].some((w) => !offered.has(w))) return 0;
  const extra = [...offered].filter((w) => !wanted.has(w));
  if (extra.some((w) => CHANGES_PRODUCT.has(w))) return 0;
  return wanted.size / (wanted.size + extra.length * 0.5);
}

export function packsNeeded(quantity: Measure | undefined, size: Measure | undefined): number {
  if (!quantity) return 1;
  const packs = size ? ratio(toBuy(quantity), size) : undefined;
  // A little under is fine: nobody needs a second 1 lb pack for 1.02 lb.
  if (packs !== undefined) return Math.max(1, Math.ceil(packs - 0.05));
  return quantity.unit === 'each' && !size ? toBuy(quantity).amount : 1;
}

export function bestMatch(item: ShoppingListItem, products: readonly CatalogProduct[]): MatchedLine | undefined {
  let best: { product: CatalogProduct; score: number } | undefined;
  for (const product of products) {
    const exact = item.product?.productId === product.productId && item.product.retailer === product.retailer;
    const score = exact ? 2 : scoreMatch(item.name, product);
    const cheaper = (product.priceCents ?? Infinity) < (best?.product.priceCents ?? Infinity);
    if (score > 0 && (!best || score > best.score || (score === best.score && cheaper))) best = { product, score };
  }
  return best && { itemId: item.id, product: best.product, packs: packsNeeded(item.quantity, best.product.size) };
}

/** Undefined as soon as one price is unknown: a partial total would look like the whole bill. */
export function totalCents(lines: readonly MatchedLine[]): number | undefined {
  let total = 0;
  for (const { product, packs } of lines) {
    if (product.priceCents === undefined) return undefined;
    total += product.priceCents * packs;
  }
  return total;
}
