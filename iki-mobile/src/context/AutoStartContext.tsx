import React, { createContext, useCallback, useContext, useMemo, useRef, useState } from "react";

/**
 * Cross-tab signalling so a background call detection event can ask Voice
 * Guard to start itself the next time its screen mounts (or immediately if
 * it's already mounted).
 */
type AutoStartContextValue = {
  pending: boolean;
  signal: () => void;
  consume: () => boolean;
  cancel: () => void;
};

const AutoStartContext = createContext<AutoStartContextValue | null>(null);

export function AutoStartProvider({ children }: React.PropsWithChildren) {
  const [pending, setPending] = useState(false);
  const flag = useRef(false);

  const signal = useCallback(() => {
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

  const value = useMemo(() => ({ pending, signal, consume, cancel }), [pending, signal, consume, cancel]);
  return <AutoStartContext.Provider value={value}>{children}</AutoStartContext.Provider>;
}

export function useAutoStart(): AutoStartContextValue {
  const ctx = useContext(AutoStartContext);
  if (!ctx) throw new Error("useAutoStart must be used inside AutoStartProvider");
  return ctx;
}
