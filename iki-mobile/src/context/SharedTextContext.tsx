import AsyncStorage from "@react-native-async-storage/async-storage";
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";

const STORAGE_KEY = "iki:shared-text";

type SharedTextContextValue = {
  sharedText: string | null;
  push: (text: string) => void;
  consume: () => string | null;
};

const SharedTextContext = createContext<SharedTextContextValue | null>(null);

export function SharedTextProvider({ children }: React.PropsWithChildren) {
  const [sharedText, setSharedText] = useState<string | null>(null);
  const bufferRef = useRef<string | null>(null);

  // Rehydrate any share-intent captured before Live Guard mounted.
  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then((value) => {
        if (value && value.length > 0) {
          bufferRef.current = value;
          setSharedText(value);
        }
      })
      .catch(() => undefined);
  }, []);

  const push = useCallback((text: string) => {
    const clean = text.trim();
    if (!clean) return;
    bufferRef.current = clean;
    setSharedText(clean);
    AsyncStorage.setItem(STORAGE_KEY, clean).catch(() => undefined);
  }, []);

  const consume = useCallback(() => {
    const value = bufferRef.current;
    bufferRef.current = null;
    setSharedText(null);
    AsyncStorage.removeItem(STORAGE_KEY).catch(() => undefined);
    return value;
  }, []);

  const value = useMemo(() => ({ sharedText, push, consume }), [sharedText, push, consume]);
  return <SharedTextContext.Provider value={value}>{children}</SharedTextContext.Provider>;
}

export function useSharedText(): SharedTextContextValue {
  const ctx = useContext(SharedTextContext);
  if (!ctx) throw new Error("useSharedText must be used inside SharedTextProvider");
  return ctx;
}
