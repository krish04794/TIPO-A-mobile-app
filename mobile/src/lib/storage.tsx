import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Level } from '../types';

/* ---------- watchlist (shared across screens) ---------- */

interface WatchCtx {
  ids: number[];
  has: (id: number) => boolean;
  toggle: (id: number) => void;
}

const Ctx = createContext<WatchCtx>({ ids: [], has: () => false, toggle: () => {} });
const KEY = 'tipo.watchlist';

export function WatchlistProvider({ children }: { children: ReactNode }) {
  const [ids, setIds] = useState<number[]>([]);
  useEffect(() => {
    AsyncStorage.getItem(KEY).then((v) => v && setIds(JSON.parse(v))).catch(() => {});
  }, []);
  const toggle = useCallback((id: number) => {
    setIds((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      AsyncStorage.setItem(KEY, JSON.stringify(next)).catch(() => {});
      return next;
    });
  }, []);
  return <Ctx.Provider value={{ ids, has: (id) => ids.includes(id), toggle }}>{children}</Ctx.Provider>;
}

export const useWatchlist = () => useContext(Ctx);

/* ---------- manual support/resistance levels per IPO + chart ---------- */

export function useManualLevels(key: string): [Level[], (l: Level[]) => void] {
  const [levels, setLevels] = useState<Level[]>([]);
  const k = `tipo.levels.${key}`;
  useEffect(() => {
    setLevels([]);
    AsyncStorage.getItem(k).then((v) => v && setLevels(JSON.parse(v))).catch(() => {});
  }, [k]);
  const save = useCallback((l: Level[]) => {
    setLevels(l);
    AsyncStorage.setItem(k, JSON.stringify(l)).catch(() => {});
  }, [k]);
  return [levels, save];
}
