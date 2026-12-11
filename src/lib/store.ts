import { useCallback, useMemo, useSyncExternalStore } from 'react';
import type { Level } from '../types';

const PREFIX = 'tipo.';
const listeners = new Set<() => void>();
const subscribe = (l: () => void) => (listeners.add(l), () => void listeners.delete(l));

export function writeJson(key: string, value: unknown) {
  if (value === undefined) localStorage.removeItem(PREFIX + key);
  else localStorage.setItem(PREFIX + key, JSON.stringify(value));
  listeners.forEach((l) => l());
}

/** React state persisted in localStorage; identity is stable until the stored string changes. */
export function usePersisted<T>(key: string, fallback: T): [T, (v: T) => void] {
  const raw = useSyncExternalStore(subscribe, () => localStorage.getItem(PREFIX + key));
  const value = useMemo<T>(() => {
    try {
      return raw ? (JSON.parse(raw) as T) : fallback;
    } catch {
      return fallback;
    }
  }, [raw]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = useCallback((v: T) => writeJson(key, v), [key]);
  return [value, set];
}

export interface LevelState {
  manual: Level[];
  showAuto: boolean;
}

const DEFAULT_LEVELS: LevelState = { manual: [], showAuto: true };
export const useLevels = (ipoId: number, chart: 'gmp' | 'price') => usePersisted<LevelState>(`levels.${ipoId}.${chart}`, DEFAULT_LEVELS);

export const useWatchlist = () => usePersisted<number[]>('watchlist', []);
