import AsyncStorage from "@react-native-async-storage/async-storage";
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

const THRESHOLD_KEY = "iki:threat-limit";
const REDACTION_MODE_KEY = "iki:redaction-mode";
const LEGACY_REDACT_KEY = "iki:redact-transcript"; // migrated on first read
const VOICE_AUTO_STOP_KEY = "iki:voice-auto-stop-seconds";
const BACKGROUND_LISTENING_KEY = "iki:background-listening";
const AUTO_START_ON_CALL_KEY = "iki:auto-start-on-call";
const DEFAULT_THRESHOLD = 70;
const MIN_THRESHOLD = 30;
const MAX_THRESHOLD = 95;

export type RedactionMode = "off" | "balanced" | "strict";
const DEFAULT_REDACTION_MODE: RedactionMode = "balanced";

/** Auto-stop Voice Guard after this many seconds of silence. 0 = off. */
export const VOICE_AUTO_STOP_OPTIONS = [0, 30, 60, 120] as const;
export type VoiceAutoStopSeconds = (typeof VOICE_AUTO_STOP_OPTIONS)[number];
const DEFAULT_VOICE_AUTO_STOP: VoiceAutoStopSeconds = 30;

function coerceMode(value: string | null): RedactionMode | null {
  if (value === "off" || value === "balanced" || value === "strict") return value;
  return null;
}
function coerceAutoStop(value: string | null): VoiceAutoStopSeconds | null {
  if (value === null) return null;
  const n = Number(value);
  return (VOICE_AUTO_STOP_OPTIONS as readonly number[]).includes(n) ? (n as VoiceAutoStopSeconds) : null;
}

type SettingsContextValue = {
  threatLimit: number;
  minThreshold: number;
  maxThreshold: number;
  defaultThreshold: number;
  redactionMode: RedactionMode;
  voiceAutoStopSeconds: VoiceAutoStopSeconds;
  backgroundListening: boolean;
  autoStartOnCall: boolean;
  setThreatLimit: (value: number) => Promise<void>;
  setRedactionMode: (value: RedactionMode) => Promise<void>;
  setVoiceAutoStopSeconds: (value: VoiceAutoStopSeconds) => Promise<void>;
  setBackgroundListening: (value: boolean) => Promise<void>;
  setAutoStartOnCall: (value: boolean) => Promise<void>;
  loaded: boolean;
};

const SettingsContext = createContext<SettingsContextValue | null>(null);

export function SettingsProvider({ children }: React.PropsWithChildren) {
  const [threatLimit, setThreatLimitState] = useState<number>(DEFAULT_THRESHOLD);
  const [redactionMode, setRedactionModeState] = useState<RedactionMode>(DEFAULT_REDACTION_MODE);
  const [voiceAutoStopSeconds, setVoiceAutoStopSecondsState] =
    useState<VoiceAutoStopSeconds>(DEFAULT_VOICE_AUTO_STOP);
  const [backgroundListening, setBackgroundListeningState] = useState<boolean>(false);
  const [autoStartOnCall, setAutoStartOnCallState] = useState<boolean>(false);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const [rawThreshold, rawMode, legacyRedact, rawAutoStop, rawBg, rawAutoCall] = await Promise.all([
          AsyncStorage.getItem(THRESHOLD_KEY),
          AsyncStorage.getItem(REDACTION_MODE_KEY),
          AsyncStorage.getItem(LEGACY_REDACT_KEY),
          AsyncStorage.getItem(VOICE_AUTO_STOP_KEY),
          AsyncStorage.getItem(BACKGROUND_LISTENING_KEY),
          AsyncStorage.getItem(AUTO_START_ON_CALL_KEY),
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
          const migrated: RedactionMode = legacyRedact === "1" ? "balanced" : "off";
          setRedactionModeState(migrated);
          AsyncStorage.setItem(REDACTION_MODE_KEY, migrated).catch(() => undefined);
          AsyncStorage.removeItem(LEGACY_REDACT_KEY).catch(() => undefined);
        }
        const autoStop = coerceAutoStop(rawAutoStop);
        if (autoStop !== null) setVoiceAutoStopSecondsState(autoStop);
        if (rawBg !== null) setBackgroundListeningState(rawBg === "1");
        if (rawAutoCall !== null) setAutoStartOnCallState(rawAutoCall === "1");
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

  const setVoiceAutoStopSeconds = useCallback(async (value: VoiceAutoStopSeconds) => {
    setVoiceAutoStopSecondsState(value);
    try {
      await AsyncStorage.setItem(VOICE_AUTO_STOP_KEY, String(value));
    } catch {
      /* best effort */
    }
  }, []);

  const setBackgroundListening = useCallback(async (value: boolean) => {
    setBackgroundListeningState(value);
    try {
      await AsyncStorage.setItem(BACKGROUND_LISTENING_KEY, value ? "1" : "0");
    } catch {
      /* best effort */
    }
  }, []);

  const setAutoStartOnCall = useCallback(async (value: boolean) => {
    setAutoStartOnCallState(value);
    try {
      await AsyncStorage.setItem(AUTO_START_ON_CALL_KEY, value ? "1" : "0");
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
      voiceAutoStopSeconds,
      backgroundListening,
      autoStartOnCall,
      setThreatLimit,
      setRedactionMode,
      setVoiceAutoStopSeconds,
      setBackgroundListening,
      setAutoStartOnCall,
      loaded,
    }),
    [
      threatLimit,
      redactionMode,
      voiceAutoStopSeconds,
      backgroundListening,
      autoStartOnCall,
      setThreatLimit,
      setRedactionMode,
      setVoiceAutoStopSeconds,
      setBackgroundListening,
      setAutoStartOnCall,
      loaded,
    ],
  );

  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useSettings(): SettingsContextValue {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error("useSettings must be used inside SettingsProvider");
  return ctx;
}
