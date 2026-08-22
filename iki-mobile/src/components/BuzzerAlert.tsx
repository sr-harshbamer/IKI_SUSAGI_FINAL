import React, { useEffect, useRef } from "react";
import { View } from "react-native";
import ErrorBanner from "./ErrorBanner";
import { useSettings } from "../context/SettingsContext";
import { fireBuzzerFx } from "../utils/buzzerFx";

type Props = {
  score: number;
  /** Optional threshold override (e.g. watchlist stricter cap). */
  threshold?: number;
  /** Called exactly once each time the score crosses the threshold upward. */
  onTrigger?: () => void;
};

export default function BuzzerAlert({ score, threshold, onTrigger }: Props) {
  const { threatLimit } = useSettings();
  const effective = typeof threshold === "number" ? threshold : threatLimit;
  const above = useRef(false);
  const cleanupRef = useRef<null | (() => Promise<void>)>(null);

  useEffect(() => {
    if (score >= effective && !above.current) {
      above.current = true;
      onTrigger?.();
      fireBuzzerFx()
        .then((cleanup) => {
          cleanupRef.current = cleanup;
        })
        .catch(() => undefined);
    }
    if (score < effective) above.current = false;
    return () => {
      cleanupRef.current?.().catch(() => undefined);
      cleanupRef.current = null;
    };
  }, [score, effective, onTrigger]);

  return score >= effective ? (
    <View accessibilityLabel="High-risk scam detected">
      <ErrorBanner warning message="⚠️ High-risk scam detected!" />
    </View>
  ) : null;
}
