import AsyncStorage from "@react-native-async-storage/async-storage";
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

const THRESHOLD_KEY = "iki:threat-limit";
const REDACTION_MODE_KEY = "iki:redaction-mode";
const LEGACY_REDACT_KEY = "iki:redact-transcript"; // migrated on first read
const DEFAULT_THRESHOLD = 70;
const MIN_THRESHOLD = 30;
const MAX_THRESHOLD = 95;

export type RedactionMode = "off" | "balanced" | "strict";
const DEFAULT_REDACTION_MODE: RedactionMode = "balanced";

function coerceMode(value: string | null): RedactionMode | null {
  if (value === "off" || value === "balanced" || value === "strict") return value;
  return null;
}

type SettingsContextValue = {
  threatLimit: number;
  minThreshold: number;
  maxThreshold: number;
  defaultThreshold: number;
  redactionMode: RedactionMode;
  setThreatLimit: (value: number) => Promise<void>;
  setRedactionMode: (value: RedactionMode) => Promise<void>;
  loaded: boolean;
};

const SettingsContext = createContext<SettingsContextValue | null>(null);

export function SettingsProvider({ children }: React.PropsWithChildren) {
  const [threatLimit, setThreatLimitState] = useState<number>(DEFAULT_THRESHOLD);
  const [redactionMode, setRedactionModeState] = useState<RedactionMode>(DEFAULT_REDACTION_MODE);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const [rawThreshold, rawMode, legacyRedact] = await Promise.all([
          AsyncStorage.getItem(THRESHOLD_KEY),
          AsyncStorage.getItem(REDACTION_MODE_KEY),
          AsyncStorage.getItem(LEGACY_REDACT_KEY),
        ]);
        if (!alive) return;
        const parsed = rawThreshold !== null ? Number(rawThreshold) : NaN;
        if (Number.isFinite(parsed) && parsed >= MIN_THRESHOLD && parsed <= MAX_THRESHOLD) {
          setThreatLimitState(parsed);
        }
        const mode = coerceMode(rawMode);
        if (mode) {
          setRedactionModeState(mode);
        } else if (legacyRedact !== null) {
          // Migrate the old boolean toggle → new tri-state.
          const migrated: RedactionMode = legacyRedact === "1" ? "balanced" : "off";
          setRedactionModeState(migrated);
          AsyncStorage.setItem(REDACTION_MODE_KEY, migrated).catch(() => undefined);
          AsyncStorage.removeItem(LEGACY_REDACT_KEY).catch(() => undefined);
        }
      } catch {
        /* best effort */
      } finally {
        if (alive) setLoaded(true);
      }
    })();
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

  const setRedactionMode = useCallback(async (value: RedactionMode) => {
    setRedactionModeState(value);
    try {
      await AsyncStorage.setItem(REDACTION_MODE_KEY, value);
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
      redactionMode,
      setThreatLimit,
      setRedactionMode,
      loaded,
    }),
    [threatLimit, redactionMode, setThreatLimit, setRedactionMode, loaded],
  );

  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useSettings(): SettingsContextValue {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error("useSettings must be used inside SettingsProvider");
  return ctx;
}
