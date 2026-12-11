import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState, Platform } from 'react-native';
import Constants from 'expo-constants';
import type { Catalogue } from '../types';

/**
 * Where the Tipo API server runs (server/index.mjs, port 8787).
 * - EXPO_PUBLIC_API_URL wins (set it for a deployed server).
 * - Web: same host as the page.
 * - Expo Go on a phone: the LAN IP of the computer running `expo start`.
 */
function resolveBase(): string {
  const env = process.env.EXPO_PUBLIC_API_URL;
  if (env) return env.replace(/\/$/, '');
  if (Platform.OS === 'web' && typeof window !== 'undefined') return `${window.location.protocol}//${window.location.hostname}:8787`;
  const host = Constants.expoConfig?.hostUri?.split(':')[0];
  if (host) return `http://${host}:8787`;
  return Platform.OS === 'android' ? 'http://10.0.2.2:8787' : 'http://localhost:8787';
}

export const API_BASE = resolveBase();

export interface Poll<T> {
  data: T | null;
  error: string | null;
  loading: boolean;
  refreshing: boolean;
  receivedAt: number | null;
  refresh: () => Promise<void>;
}

/** Fetch JSON and re-poll; keeps last good data on error; pauses when the app is backgrounded. */
export function usePoll<T>(path: string | null, everyMs: number, opts: { keepPrevious?: boolean } = {}): Poll<T> {
  const [state, setState] = useState({ data: null as T | null, error: null as string | null, loading: !!path, refreshing: false, receivedAt: null as number | null });
  const pathRef = useRef(path);
  pathRef.current = path;

  const load = useCallback(async (manual = false) => {
    const p = pathRef.current;
    if (!p) return;
    if (manual) setState((s) => ({ ...s, refreshing: true }));
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 25_000);
      const res = await fetch(API_BASE + p, { signal: ctrl.signal });
      clearTimeout(timer);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || `HTTP ${res.status}`);
      if (pathRef.current === p) setState({ data: json as T, error: null, loading: false, refreshing: false, receivedAt: Date.now() });
    } catch (e) {
      const msg = (e as Error).name === 'AbortError' ? 'Request timed out' : (e as Error).message || 'Network error';
      setState((s) => ({ ...s, error: msg, loading: false, refreshing: false }));
    }
  }, []);

  useEffect(() => {
    // keepPrevious: show the old data (refreshing) while a changed request loads, instead of a skeleton
    setState((s) => (opts.keepPrevious && s.data ? { ...s, refreshing: true, error: null } : { data: null, error: null, loading: !!path, refreshing: false, receivedAt: null }));
    if (!path) return;
    load();
    const id = setInterval(() => AppState.currentState === 'active' && load(), everyMs);
    const sub = AppState.addEventListener('change', (s) => s === 'active' && load());
    return () => {
      clearInterval(id);
      sub.remove();
    };
  }, [path, everyMs, load]); // eslint-disable-line react-hooks/exhaustive-deps

  return { ...state, refresh: () => load(true) };
}

const CatalogueCtx = createContext<Poll<Catalogue> | null>(null);

export function CatalogueProvider({ children }: { children: ReactNode }) {
  const poll = usePoll<Catalogue>('/api/ipos', 60_000);
  return <CatalogueCtx.Provider value={poll}>{children}</CatalogueCtx.Provider>;
}

export const useCatalogue = () => useContext(CatalogueCtx)!;
