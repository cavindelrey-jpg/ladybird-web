import { useEffect, useState } from 'react';
import { isSuccess, type Result } from '../lib/result';
import { humanizeError } from '../lib/errors';

interface AsyncState<T> {
  data: T | null;
  loading: boolean;
  error: string | null;
}

/**
 * Runs an api/* call on mount (and whenever `deps` changes) and exposes
 * its Result<T> as a plain {data, loading, error} triple, so pages don't
 * repeat this branching for every query. `enabled: false` skips the call
 * (e.g. while a required id/param is not yet known).
 */
export function useAsync<T>(
  load: () => Promise<Result<T>>,
  deps: unknown[],
  enabled = true,
): AsyncState<T> & { reload: () => void } {
  const [state, setState] = useState<AsyncState<T>>({ data: null, loading: enabled, error: null });
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!enabled) {
      setState({ data: null, loading: false, error: null });
      return;
    }

    let cancelled = false;
    setState((prev) => ({ ...prev, loading: true, error: null }));

    load().then((result) => {
      if (cancelled) return;
      if (isSuccess(result)) {
        setState({ data: result.value, loading: false, error: null });
      } else {
        setState({ data: null, loading: false, error: humanizeError(result.cause ?? result.message) });
      }
    });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, enabled, reloadKey]);

  return { ...state, reload: () => setReloadKey((k) => k + 1) };
}
