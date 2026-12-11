import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { Catalogue } from '../types';

export interface Poll<T> {
  data: T | null;
  error: string | null;
  loading: boolean;
  /** when the client last received data */
  receivedAt: number | null;
  refresh: () => void;
}

/** Fetch JSON and re-poll on an interval; keeps last good data on error, pauses while the tab is hidden. */
export function usePoll<T>(url: string | null, everyMs: number): Poll<T> {
  const [state, setState] = useState<{ data: T | null; error: string | null; loading: boolean; receivedAt: number | null }>({
    data: null, error: null, loading: !!url, receivedAt: null,
  });
  const urlRef = useRef(url);
  urlRef.current = url;

  const load = useCallback(async (signal?: AbortSignal) => {
    const u = urlRef.current;
    if (!u) return;
    setState((s) => ({ ...s, loading: s.data == null }));
    try {
      const res = await fetch(u, { signal });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || `HTTP ${res.status}`);
      if (urlRef.current === u) setState({ data: json as T, error: null, loading: false, receivedAt: Date.now() });
    } catch (e) {
      if ((e as Error).name === 'AbortError') return;
      setState((s) => ({ ...s, error: (e as Error).message, loading: false }));
    }
  }, []);

  useEffect(() => {
    setState({ data: null, error: null, loading: !!url, receivedAt: null });
    if (!url) return;
    const ctrl = new AbortController();
    load(ctrl.signal);
    const id = setInterval(() => document.visibilityState === 'visible' && load(), everyMs);
    const onVis = () => document.visibilityState === 'visible' && load();
    document.addEventListener('visibilitychange', onVis);
    return () => {
      ctrl.abort();
      clearInterval(id);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [url, everyMs, load]);

  return { ...state, refresh: () => void load() };
}

export const CatalogueContext = createContext<Poll<Catalogue> | null>(null);
export const useCatalogue = () => useContext(CatalogueContext)!;
