import AsyncStorage from "@react-native-async-storage/async-storage";
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";

const STORAGE_KEY = "iki:digest-events";
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_EVENTS = 200;

export type DigestSource = "live" | "voice";

export type DigestEvent = {
  id: string;
  source: DigestSource;
  score: number;
  category: string | null;
  senderId: string | null;
  buzzer: boolean;
  ts: number;
};

export type WeekSummary = {
  total: number;
  buzzers: number;
  byCategory: { category: string; count: number }[];
  bySource: { source: DigestSource; count: number }[];
  topScore: number;
  latestTs: number | null;
  startTs: number;
  endTs: number;
};

type DigestContextValue = {
  events: DigestEvent[];
  loaded: boolean;
  log: (event: Omit<DigestEvent, "id" | "ts">) => void;
  weekSummary: () => WeekSummary;
  clear: () => Promise<void>;
};

const DigestContext = createContext<DigestContextValue | null>(null);

function makeId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function DigestProvider({ children }: React.PropsWithChildren) {
  const [events, setEvents] = useState<DigestEvent[]>([]);
  const [loaded, setLoaded] = useState(false);
  const writing = useRef(false);

  useEffect(() => {
    let alive = true;
    AsyncStorage.getItem(STORAGE_KEY)
      .then((raw) => {
        if (!alive || !raw) return;
        try {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) setEvents(parsed);
        } catch {
          /* ignore */
        }
      })
      .catch(() => undefined)
      .finally(() => alive && setLoaded(true));
    return () => {
      alive = false;
    };
  }, []);

  const persist = useCallback(async (next: DigestEvent[]) => {
    if (writing.current) return;
    writing.current = true;
    try {
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      /* best effort */
    } finally {
      writing.current = false;
    }
  }, []);

  const log = useCallback(
    (event: Omit<DigestEvent, "id" | "ts">) => {
      setEvents((prev) => {
        const cutoff = Date.now() - WEEK_MS * 2; // keep two weeks for future digests
        const fresh: DigestEvent = { ...event, id: makeId(), ts: Date.now() };
        const next = [fresh, ...prev.filter((e) => e.ts >= cutoff)].slice(0, MAX_EVENTS);
        persist(next);
        return next;
      });
    },
    [persist],
  );

  const weekSummary = useCallback<() => WeekSummary>(() => {
    const now = Date.now();
    const startTs = now - WEEK_MS;
    const window = events.filter((e) => e.ts >= startTs);
    const byCategoryMap = new Map<string, number>();
    const bySourceMap = new Map<DigestSource, number>();
    let buzzers = 0;
    let topScore = 0;
    let latestTs: number | null = null;
    for (const e of window) {
      const cat = e.category || "Unclassified";
      byCategoryMap.set(cat, (byCategoryMap.get(cat) || 0) + 1);
      bySourceMap.set(e.source, (bySourceMap.get(e.source) || 0) + 1);
      if (e.buzzer) buzzers += 1;
      if (e.score > topScore) topScore = e.score;
      if (latestTs === null || e.ts > latestTs) latestTs = e.ts;
    }
    return {
      total: window.length,
      buzzers,
      byCategory: [...byCategoryMap.entries()]
        .map(([category, count]) => ({ category, count }))
        .sort((a, b) => b.count - a.count),
      bySource: [...bySourceMap.entries()]
        .map(([source, count]) => ({ source, count }))
        .sort((a, b) => b.count - a.count),
      topScore,
      latestTs,
      startTs,
      endTs: now,
    };
  }, [events]);

  const clear = useCallback(async () => {
    setEvents([]);
    await persist([]);
  }, [persist]);

  const value = useMemo<DigestContextValue>(() => ({ events, loaded, log, weekSummary, clear }), [events, loaded, log, weekSummary, clear]);

  return <DigestContext.Provider value={value}>{children}</DigestContext.Provider>;
}

export function useDigest(): DigestContextValue {
  const ctx = useContext(DigestContext);
  if (!ctx) throw new Error("useDigest must be used inside DigestProvider");
  return ctx;
}
