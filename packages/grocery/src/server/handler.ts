import { isValidMeasure } from '../measure';
import {
  MAX_ITEMS, MAX_NAME_LENGTH, parsePostalCode, type HandoffRequest, type HandoffResponse, type StoresResponse,
} from '../protocol';
import { createShoppingListPage, getNearbyStores, type InstacartClientOptions } from './instacart';

export interface HandlerOptions extends InstacartClientOptions {
  /** Return false to refuse. Required, because an open route lets anyone spend your Instacart quota. */
  authorize: (request: Request) => boolean | Promise<boolean>;
  onError?: (error: unknown) => void;
}

const CACHE_MS = 24 * 60 * 60 * 1000;
const CACHE_SIZE = 500;

const text = (value: unknown, max: number): string | undefined => {
  const trimmed = typeof value === 'string' ? value.trim() : '';
  return trimmed && trimmed.length <= max ? trimmed : undefined;
};

/** Rebuilds the request from known fields only, or returns undefined if anything is off. */
export function parseHandoffRequest(value: unknown): HandoffRequest | undefined {
  const body = value as Partial<HandoffRequest> | null;
  const title = text(body?.title, MAX_NAME_LENGTH);
  if (!title || !Array.isArray(body?.items) || !body.items.length || body.items.length > MAX_ITEMS) return undefined;
  const items: HandoffRequest['items'] = [];
  for (const raw of body.items as (Partial<HandoffRequest['items'][number]> | null)[]) {
    const name = text(raw?.name, MAX_NAME_LENGTH);
    if (!name) return undefined;
    if (raw?.quantity != null && !isValidMeasure(raw.quantity)) return undefined;
    items.push({
      name,
      quantity: raw?.quantity ? { amount: raw.quantity.amount, unit: raw.quantity.unit } : undefined,
      barcode: text(raw?.barcode, 14),
    });
  }
  return { title, items };
}

/**
 * A standard Request to Response handler for POST …/handoff and GET …/stores.
 * Works as an Expo API route, and in Node, Deno, Bun or a Worker. Put rate
 * limits and CORS in front of it.
 */
export function createInstacartHandler({ authorize, onError, ...client }: HandlerOptions) {
  // Instacart asks for links to be reused until the list changes.
  const cache = new Map<string, { body: HandoffResponse | StoresResponse; until: number }>();

  const cached = async (key: string, load: () => Promise<HandoffResponse | StoresResponse>) => {
    const hit = cache.get(key);
    if (hit && hit.until > Date.now()) return Response.json(hit.body);
    cache.delete(key);
    try {
      const body = await load();
      if (cache.size >= CACHE_SIZE) cache.delete(cache.keys().next().value!);
      cache.set(key, { body, until: Date.now() + CACHE_MS });
      return Response.json(body);
    } catch (error) {
      onError?.(error);
      return Response.json({ error: 'The store could not be reached' }, { status: 502 });
    }
  };

  return async function handle(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const route = `${request.method} ${url.pathname.replace(/\/$/, '').split('/').pop()}`;
    if (route !== 'POST handoff' && route !== 'GET stores') return Response.json({ error: 'Not found' }, { status: 404 });
    if (!(await authorize(request))) return Response.json({ error: 'Not signed in' }, { status: 401 });

    if (route === 'GET stores') {
      const place = parsePostalCode(url.searchParams.get('postalCode') ?? '');
      if (!place) return Response.json({ error: 'The postal code could not be read' }, { status: 400 });
      return cached(`stores:${place.postalCode}`, async () => ({ stores: await getNearbyStores(place, client) }));
    }
    const list = parseHandoffRequest(await request.json().catch(() => undefined));
    if (!list) return Response.json({ error: 'The list could not be read' }, { status: 400 });
    return cached(`list:${JSON.stringify(list)}`, async () => ({ url: await createShoppingListPage(list, client) }));
  };
}
