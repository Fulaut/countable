import { useCallback, useEffect, useRef, useState } from 'react';
import { messageFor } from './RecipeView';

/** Runs one request at a time. A newer one, or leaving the screen, cancels the older. */
export function useTask(explain: (error: unknown) => string = messageFor) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const current = useRef<AbortController | null>(null);
  useEffect(() => () => current.current?.abort(), []);
  const run = useCallback(async <T,>(key: string, work: (signal: AbortSignal) => Promise<T>, done: (value: T) => void) => {
    current.current?.abort();
    const mine = new AbortController();
    current.current = mine;
    setBusy(key);
    setError(null);
    try {
      const value = await work(mine.signal);
      if (!mine.signal.aborted) done(value);
    } catch (e) {
      if (!mine.signal.aborted) setError(explain(e));
    }
    if (!mine.signal.aborted) setBusy(null);
  }, [explain]);
  const cancel = useCallback(() => {
    current.current?.abort();
    setBusy(null);
  }, []);
  return { busy, error, run, cancel };
}
