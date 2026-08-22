import AsyncStorage from "@react-native-async-storage/async-storage";
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

const STORAGE_KEY = "iki:watchlist";
// When a sender is on the watchlist we clamp the alert threshold down by
// this many points, but never below MIN_EFFECTIVE.
const STRICTER_BY = 20;
const MIN_EFFECTIVE = 30;

type WatchlistContextValue = {
  entries: string[];
  loaded: boolean;
  isWatched: (senderId: string) => boolean;
  add: (senderId: string) => Promise<void>;
  remove: (senderId: string) => Promise<void>;
  toggle: (senderId: string) => Promise<void>;
  effectiveThreshold: (baseThreshold: number, senderId: string | null | undefined) => number;
};

const WatchlistContext = createContext<WatchlistContextValue | null>(null);

function normalise(id: string): string {
  return id.trim().toLowerCase();
}

export function WatchlistProvider({ children }: React.PropsWithChildren) {
  const [entries, setEntries] = useState<string[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let alive = true;
    AsyncStorage.getItem(STORAGE_KEY)
      .then((raw) => {
        if (!alive || !raw) return;
        try {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) setEntries(parsed.filter((x) => typeof x === "string"));
        } catch {
          /* corrupt — ignore */
        }
      })
      .catch(() => undefined)
      .finally(() => alive && setLoaded(true));
    return () => {
      alive = false;
    };
  }, []);

  const persist = useCallback(async (next: string[]) => {
    setEntries(next);
    try {
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      /* best effort */
    }
  }, []);

  const add = useCallback(
    async (senderId: string) => {
      const id = normalise(senderId);
      if (!id || entries.includes(id)) return;
      await persist([...entries, id]);
    },
    [entries, persist],
  );

  const remove = useCallback(
    async (senderId: string) => {
      const id = normalise(senderId);
      await persist(entries.filter((x) => x !== id));
    },
    [entries, persist],
  );

  const isWatched = useCallback((senderId: string) => entries.includes(normalise(senderId)), [entries]);

  const toggle = useCallback(
    async (senderId: string) => {
      const id = normalise(senderId);
      if (!id) return;
      if (entries.includes(id)) await remove(id);
      else await add(id);
    },
    [entries, add, remove],
  );

  const effectiveThreshold = useCallback(
    (baseThreshold: number, senderId: string | null | undefined) => {
      if (!senderId) return baseThreshold;
      if (!isWatched(senderId)) return baseThreshold;
      return Math.max(MIN_EFFECTIVE, baseThreshold - STRICTER_BY);
    },
    [isWatched],
  );

  const value = useMemo<WatchlistContextValue>(
    () => ({ entries, loaded, isWatched, add, remove, toggle, effectiveThreshold }),
    [entries, loaded, isWatched, add, remove, toggle, effectiveThreshold],
  );

  return <WatchlistContext.Provider value={value}>{children}</WatchlistContext.Provider>;
}

export function useWatchlist(): WatchlistContextValue {
  const ctx = useContext(WatchlistContext);
  if (!ctx) throw new Error("useWatchlist must be used inside WatchlistProvider");
  return ctx;
}
