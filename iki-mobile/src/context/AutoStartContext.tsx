import React, { createContext, useCallback, useContext, useMemo, useRef, useState } from "react";

/**
 * Cross-tab signalling from the call-detection bridge into Voice Guard.
 *
 *   • `pending` fires exactly once per detected call. Voice Guard consumes
 *     it on mount / focus to auto-start recording.
 *   • `callerNumber` is a best-effort preview of the incoming phone number
 *     (Android only, subject to READ_PHONE_STATE / READ_CALL_LOG grants;
 *     iOS returns `null` because CallKit hides the number from third-party
 *     apps by design). Voice Guard shows it as a preview and cross-refs it
 *     against the watchlist.
 */
type AutoStartContextValue = {
  pending: boolean;
  callerNumber: string | null;
  signal: (callerNumber?: string | null) => void;
  consume: () => boolean;
  cancel: () => void;
  clearCallerNumber: () => void;
};

const AutoStartContext = createContext<AutoStartContextValue | null>(null);

export function AutoStartProvider({ children }: React.PropsWithChildren) {
  const [pending, setPending] = useState(false);
  const [callerNumber, setCallerNumber] = useState<string | null>(null);
  const flag = useRef(false);

  const signal = useCallback((incomingNumber?: string | null) => {
    if (incomingNumber && incomingNumber.trim().length > 0) {
      setCallerNumber(incomingNumber.trim());
    }
    if (flag.current) return;
    flag.current = true;
    setPending(true);
  }, []);

  const consume = useCallback(() => {
    if (!flag.current) return false;
    flag.current = false;
    setPending(false);
    return true;
  }, []);

  const cancel = useCallback(() => {
    if (!flag.current) return;
    flag.current = false;
    setPending(false);
  }, []);

  const clearCallerNumber = useCallback(() => setCallerNumber(null), []);

  const value = useMemo(
    () => ({ pending, callerNumber, signal, consume, cancel, clearCallerNumber }),
    [pending, callerNumber, signal, consume, cancel, clearCallerNumber],
  );
  return <AutoStartContext.Provider value={value}>{children}</AutoStartContext.Provider>;
}

export function useAutoStart(): AutoStartContextValue {
  const ctx = useContext(AutoStartContext);
  if (!ctx) throw new Error("useAutoStart must be used inside AutoStartProvider");
  return ctx;
}
