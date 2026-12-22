import { FoodDataError } from './http';
import type { FoodData, SearchOptions } from './types';

const json = (body: unknown, status = 200, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...extra } });

/**
 * Standard Request/Response handler that keeps the USDA key on the server. Mount it in an Expo
 * API route, Hono, a Worker or Node. Add the app's own sign-in check and CORS rules around it.
 */
export function createFoodApiHandler(data: FoodData, { basePath = '' } = {}): (request: Request) => Promise<Response> {
  return async (request) => {
    if (request.method !== 'GET') return json({ error: 'method-not-allowed' }, 405);
    const url = new URL(request.url);
    if (!url.pathname.startsWith(basePath)) return json({ error: 'not-found' }, 404);
    const [, resource, rawArg] = url.pathname.slice(basePath.length).split('/');
    try {
      const arg = decodeURIComponent(rawArg ?? '');
      if (resource === 'foods' && arg === 'search') {
        const kind = url.searchParams.get('kind') ?? 'all';
        const limit = Number(url.searchParams.get('limit') ?? 20);
        const q = url.searchParams.get('q') ?? '';
        if (!['all', 'generic', 'branded'].includes(kind) || !Number.isInteger(limit) || limit < 1 || limit > 50 || q.length > 100) {
          return json({ error: 'bad-request' }, 400);
        }
        return json({ foods: await data.search(q, { limit, kind: kind as NonNullable<SearchOptions['kind']> }) });
      }
      const food = resource === 'foods' && arg ? await data.getById(arg) : resource === 'barcodes' && arg ? await data.getByBarcode(arg) : null;
      return food ? json({ food }) : json({ error: 'not-found' }, 404);
    } catch (error) {
      if (error instanceof URIError) return json({ error: 'bad-request' }, 400);
      if (error instanceof FoodDataError && error.code === 'rate-limited') {
        return json({ error: error.code }, 429, error.retryAfterSeconds ? { 'Retry-After': String(error.retryAfterSeconds) } : {});
      }
      // Details may name the upstream; the caller only needs to know it failed.
      return json({ error: 'unavailable' }, 502);
    }
  };
}
