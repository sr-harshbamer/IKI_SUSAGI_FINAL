import AsyncStorage from "@react-native-async-storage/async-storage";
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

const STORAGE_KEY = "iki:threat-limit";
const DEFAULT_THRESHOLD = 70;
const MIN_THRESHOLD = 30;
const MAX_THRESHOLD = 95;

type SettingsContextValue = {
  threatLimit: number;
  minThreshold: number;
  maxThreshold: number;
  defaultThreshold: number;
  setThreatLimit: (value: number) => Promise<void>;
  loaded: boolean;
};

const SettingsContext = createContext<SettingsContextValue | null>(null);

export function SettingsProvider({ children }: React.PropsWithChildren) {
  const [threatLimit, setThreatLimitState] = useState<number>(DEFAULT_THRESHOLD);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let alive = true;
    AsyncStorage.getItem(STORAGE_KEY)
      .then((value) => {
        if (!alive) return;
        const parsed = value !== null ? Number(value) : NaN;
        if (Number.isFinite(parsed) && parsed >= MIN_THRESHOLD && parsed <= MAX_THRESHOLD) {
          setThreatLimitState(parsed);
        }
      })
      .catch(() => undefined)
      .finally(() => alive && setLoaded(true));
    return () => {
      alive = false;
    };
  }, []);

  const setThreatLimit = useCallback(async (value: number) => {
    const clamped = Math.min(MAX_THRESHOLD, Math.max(MIN_THRESHOLD, Math.round(value)));
    setThreatLimitState(clamped);
    try {
      await AsyncStorage.setItem(STORAGE_KEY, String(clamped));
    } catch {
      /* best effort */
    }
  }, []);

  const value = useMemo<SettingsContextValue>(
    () => ({
      threatLimit,
      minThreshold: MIN_THRESHOLD,
      maxThreshold: MAX_THRESHOLD,
      defaultThreshold: DEFAULT_THRESHOLD,
      setThreatLimit,
      loaded,
    }),
    [threatLimit, setThreatLimit, loaded],
  );

  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useSettings(): SettingsContextValue {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error("useSettings must be used inside SettingsProvider");
  return ctx;
}
