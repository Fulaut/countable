export class FoodDataError extends Error {
  constructor(
    message: string,
    readonly code: 'rate-limited' | 'unauthorized' | 'unavailable' | 'bad-response',
    readonly retryAfterSeconds?: number,
  ) {
    super(message);
    this.name = 'FoodDataError';
  }
}

export type Fetch = typeof fetch;

export function abortError(): Error {
  const error = new Error('Aborted');
  error.name = 'AbortError';
  return error;
}

/** Refuses calls over the limit instead of queueing: an upstream ban costs more than a failed lookup. */
export class RateLimiter {
  private times: number[] = [];
  constructor(private readonly max: number, private readonly windowMs: number, private readonly now = Date.now) {}

  take(who: string): void {
    const now = this.now();
    this.times = this.times.filter((t) => now - t < this.windowMs);
    if (this.times.length >= this.max) {
      const wait = Math.ceil((this.times[0]! + this.windowMs - now) / 1000);
      throw new FoodDataError(`${who}: local request limit reached`, 'rate-limited', wait);
    }
    this.times.push(now);
  }
}

/** JSON request with a timeout and one retry for temporary failures. Returns null on 404. */
export async function requestJson(fetchFn: Fetch, who: string, url: string, init: RequestInit = {}, timeoutMs = 10_000): Promise<unknown> {
  for (let attempt = 0; ; attempt++) {
    // AbortSignal.timeout and AbortSignal.any do not exist in every React Native runtime.
    const controller = new AbortController();
    const abort = () => controller.abort();
    const caller = init.signal;
    if (caller?.aborted) throw abortError();
    caller?.addEventListener('abort', abort);
    const timer = setTimeout(abort, timeoutMs);
    let response: Response;
    try {
      response = await fetchFn(url, { ...init, signal: controller.signal });
    } catch (cause) {
      if (caller?.aborted) throw abortError();
      if (attempt === 0) continue;
      throw new FoodDataError(`${who}: could not be reached (${cause instanceof Error ? cause.message : 'network error'})`, 'unavailable');
    } finally {
      clearTimeout(timer);
      caller?.removeEventListener('abort', abort);
    }
    if (response.ok) {
      try {
        return await response.json();
      } catch {
        throw new FoodDataError(`${who}: response was not JSON`, 'bad-response');
      }
    }
    if (response.status === 404) return null;
    if (response.status === 401 || response.status === 403) throw new FoodDataError(`${who}: refused the request (HTTP ${response.status})`, 'unauthorized');
    if (response.status === 429) {
      const after = Number(response.headers.get('retry-after'));
      throw new FoodDataError(`${who}: rate limit reached`, 'rate-limited', after > 0 ? after : undefined);
    }
    if (response.status >= 500 && attempt === 0) {
      await new Promise((r) => setTimeout(r, 400));
      continue;
    }
    throw new FoodDataError(`${who}: HTTP ${response.status}`, response.status >= 500 ? 'unavailable' : 'bad-response');
  }
}
