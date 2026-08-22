import AsyncStorage from "@react-native-async-storage/async-storage";
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

const THRESHOLD_KEY = "iki:threat-limit";
const REDACT_KEY = "iki:redact-transcript";
const DEFAULT_THRESHOLD = 70;
const MIN_THRESHOLD = 30;
const MAX_THRESHOLD = 95;
const DEFAULT_REDACT = true;

type SettingsContextValue = {
  threatLimit: number;
  minThreshold: number;
  maxThreshold: number;
  defaultThreshold: number;
  redactTranscript: boolean;
  setThreatLimit: (value: number) => Promise<void>;
  setRedactTranscript: (value: boolean) => Promise<void>;
  loaded: boolean;
};

const SettingsContext = createContext<SettingsContextValue | null>(null);

export function SettingsProvider({ children }: React.PropsWithChildren) {
  const [threatLimit, setThreatLimitState] = useState<number>(DEFAULT_THRESHOLD);
  const [redactTranscript, setRedactState] = useState<boolean>(DEFAULT_REDACT);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let alive = true;
    Promise.all([AsyncStorage.getItem(THRESHOLD_KEY), AsyncStorage.getItem(REDACT_KEY)])
      .then(([rawThreshold, rawRedact]) => {
        if (!alive) return;
        const parsed = rawThreshold !== null ? Number(rawThreshold) : NaN;
        if (Number.isFinite(parsed) && parsed >= MIN_THRESHOLD && parsed <= MAX_THRESHOLD) {
          setThreatLimitState(parsed);
        }
        if (rawRedact !== null) setRedactState(rawRedact === "1");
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
      await AsyncStorage.setItem(THRESHOLD_KEY, String(clamped));
    } catch {
      /* best effort */
    }
  }, []);

  const setRedactTranscript = useCallback(async (value: boolean) => {
    setRedactState(value);
    try {
      await AsyncStorage.setItem(REDACT_KEY, value ? "1" : "0");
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
      redactTranscript,
      setThreatLimit,
      setRedactTranscript,
      loaded,
    }),
    [threatLimit, redactTranscript, setThreatLimit, setRedactTranscript, loaded],
  );

  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useSettings(): SettingsContextValue {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error("useSettings must be used inside SettingsProvider");
  return ctx;
}
