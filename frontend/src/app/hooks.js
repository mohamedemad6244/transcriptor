import { useCallback, useEffect, useRef, useState } from 'react';

// Loads data for a page: { data, error, loading, reload, setData }.
// `reload(true)` refreshes without showing the loading state again.
export function useLoad(fn, deps = []) {
  const [state, setState] = useState({ loading: true });
  const turn = useRef(0);
  const run = useCallback(async (quiet) => {
    const mine = ++turn.current;
    if (quiet !== true) setState((s) => ({ ...s, loading: true, error: undefined }));
    try {
      const data = await fn();
      if (mine === turn.current) setState({ data, loading: false });
    } catch (error) {
      if (mine === turn.current) setState((s) => ({ data: s.data, error, loading: false }));
    }
    // The page says when to load again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  useEffect(() => {
    run();
    return () => {
      turn.current++;
    };
  }, [run]);
  const setData = useCallback((next) => setState((s) => ({ ...s, data: typeof next === 'function' ? next(s.data) : next })), []);
  return { ...state, reload: run, setData };
}

// Extra information that a page can live without: a failure gives the fallback, not an error page.
export const orElse = (promise, fallback) => promise.catch(() => fallback);

export const useNarrow = (px = 1024) => {
  const query = `(width < ${px}px)`;
  const [narrow, setNarrow] = useState(() => matchMedia(query).matches);
  useEffect(() => {
    const m = matchMedia(query);
    const on = () => setNarrow(m.matches);
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, [query]);
  return narrow;
};

export const saveFile = (blob, name) => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
