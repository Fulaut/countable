import type { MeasureUnit } from '@countable/shared';
import { isInstacartUrl, parsePostalCode, type HandoffRequest, type StoresResponse } from '../protocol';

/** https://docs.instacart.com/developer_platform_api/api/units_of_measurement */
const UNIT_NAMES: Record<MeasureUnit, string> = {
  g: 'gram', kg: 'kilogram', ml: 'milliliter', l: 'liter', oz: 'ounce', lb: 'pound',
  tsp: 'teaspoon', tbsp: 'tablespoon', cup: 'cup', each: 'each',
};

export const INSTACART_URLS = {
  development: 'https://connect.dev.instacart.tools',
  production: 'https://connect.instacart.com',
} as const;

export interface InstacartClientOptions {
  apiKey: string;
  environment: keyof typeof INSTACART_URLS;
  /** Where Instacart's "back" link returns to. */
  linkbackUrl?: string;
  timeoutMs?: number;
  fetch?: typeof fetch;
}

/** Instacart takes 12 or 14 digit codes. 13 digit EANs become 14 with a leading zero. */
function upcFor(barcode?: string): string | undefined {
  if (!barcode || !/^\d+$/.test(barcode)) return undefined;
  if (barcode.length === 13) return `0${barcode}`;
  return barcode.length === 12 || barcode.length === 14 ? barcode : undefined;
}

export function toInstacartBody(request: HandoffRequest, linkbackUrl?: string) {
  const usedUpcs = new Set<string>();
  return {
    title: request.title,
    link_type: 'shopping_list',
    line_items: request.items.map((item) => {
      // The whole request is refused if one code appears on two lines.
      const candidate = upcFor(item.barcode);
      const upc = candidate && !usedUpcs.has(candidate) ? candidate : undefined;
      if (upc) usedUpcs.add(upc);
      return {
        name: item.name,
        ...(upc && { upcs: [upc] }),
        ...(item.quantity && {
          line_item_measurements: [{ quantity: item.quantity.amount, unit: UNIT_NAMES[item.quantity.unit] }],
        }),
      };
    }),
    ...(linkbackUrl && { landing_page_configuration: { partner_linkback_url: linkbackUrl } }),
  };
}

async function call(
  { apiKey, environment, timeoutMs = 10_000, fetch: send = fetch }: InstacartClientOptions, path: string, init: RequestInit,
): Promise<unknown> {
  const response = await send(`${INSTACART_URLS[environment]}/idp/v1/${path}`, {
    ...init,
    headers: { Accept: 'application/json', 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok) throw new Error(`Instacart answered ${response.status}: ${(await response.text()).slice(0, 500)}`);
  return response.json();
}

/** https://docs.instacart.com/developer_platform_api/api/retailers/get_nearby_retailers */
export async function getNearbyStores(
  place: NonNullable<ReturnType<typeof parsePostalCode>>, client: InstacartClientOptions,
): Promise<StoresResponse['stores']> {
  const query = new URLSearchParams({ postal_code: place.postalCode, country_code: place.country });
  const answer = await call(client, `retailers?${query}`, { method: 'GET' });
  const retailers = (answer as { retailers?: { retailer_key?: string; name?: string }[] }).retailers ?? [];
  return retailers.flatMap((r) => (r.retailer_key && r.name ? [{ id: r.retailer_key, name: r.name }] : []));
}

/** https://docs.instacart.com/developer_platform_api/api/products/create_shopping_list_page */
export async function createShoppingListPage(
  request: HandoffRequest,
  client: InstacartClientOptions,
): Promise<string> {
  const answer = await call(client, 'products/products_link', {
    method: 'POST', body: JSON.stringify(toInstacartBody(request, client.linkbackUrl)),
  });
  const url = (answer as { products_link_url?: unknown }).products_link_url;
  if (!isInstacartUrl(url)) throw new Error('Instacart answered without a usable link');
  return url;
}
