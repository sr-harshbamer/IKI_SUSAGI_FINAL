import { useEffect, useRef, useState } from "react";
import { localLookup, reverseLookup, LookupResult } from "../utils/reverseLookup";

/**
 * Run a reverse-number scam lookup for the given number.
 *
 * Returns the local heuristic result immediately (offline-friendly) and
 * upgrades to the hybrid result the moment the backend responds. If the
 * caller number changes mid-flight, the older network response is ignored.
 */
export default function useReverseLookup(number: string | null | undefined): {
  result: LookupResult;
  loading: boolean;
} {
  const [result, setResult] = useState<LookupResult>(() => localLookup(number));
  const [loading, setLoading] = useState(false);
  const inflight = useRef<string | null>(null);

  useEffect(() => {
    if (!number || !number.trim()) {
      setResult({ verdict: "clean", reasons: [], source: "local" });
      setLoading(false);
      inflight.current = null;
      return;
    }
    // Snap to the local verdict first so the UI is never blank.
    setResult(localLookup(number));
    setLoading(true);
    inflight.current = number;
    reverseLookup(number)
      .then((next) => {
        if (inflight.current !== number) return; // superseded
        setResult(next);
      })
      .finally(() => {
        if (inflight.current === number) setLoading(false);
      });
    return () => {
      // Best-effort cancel — subsequent updates check the ref.
      if (inflight.current === number) inflight.current = null;
    };
  }, [number]);

  return { result, loading };
}
