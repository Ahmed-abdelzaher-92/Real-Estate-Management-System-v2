import { useCallback, useEffect, useRef, useState } from 'react';

/** Runs an async loader and tracks loading / error / data. reload() re-runs it. */
export function useAsync(loader, deps = []) {
  const [state, setState] = useState({ data: null, error: null, loading: true });
  const seq = useRef(0);
  const run = useCallback(() => {
    const id = ++seq.current;
    setState((s) => ({ ...s, loading: true, error: null }));
    loader().then(
      (data) => { if (id === seq.current) setState({ data, error: null, loading: false }); },
      (error) => { if (id === seq.current) setState({ data: null, error, loading: false }); },
    );
  }, deps); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { run(); return () => { seq.current++; }; }, [run]);
  return { ...state, reload: run };
}

export function useDebounced(value, ms = 350) {
  const [v, setV] = useState(value);
  useEffect(() => { const t = setTimeout(() => setV(value), ms); return () => clearTimeout(t); }, [value, ms]);
  return v;
}

/** Guards a handler against double-clicks: returns [wrapped, busy]. */
export function useBusy(fn) {
  const [busy, setBusy] = useState(false);
  const ref = useRef(false);
  const wrapped = useCallback(async (...a) => {
    if (ref.current) return undefined;
    ref.current = true; setBusy(true);
    try { return await fn(...a); } finally { ref.current = false; setBusy(false); }
  }, [fn]);
  return [wrapped, busy];
}
