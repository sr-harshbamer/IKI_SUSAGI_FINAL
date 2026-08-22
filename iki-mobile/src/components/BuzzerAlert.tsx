import { Audio } from "expo-av";
import * as Haptics from "expo-haptics";
import React, { useEffect, useRef } from "react";
import { View } from "react-native";
import ErrorBanner from "./ErrorBanner";
import { useSettings } from "../context/SettingsContext";

type Props = {
  score: number;
  /**
   * Optional override — when set (e.g. Watchlist Contacts stricter cap),
   * the buzzer fires at this score instead of the user's default threshold.
   */
  threshold?: number;
  /** Called exactly once each time the score crosses the threshold upward. */
  onTrigger?: () => void;
};

export default function BuzzerAlert({ score, threshold, onTrigger }: Props) {
  const { threatLimit } = useSettings();
  const effective = typeof threshold === "number" ? threshold : threatLimit;
  const above = useRef(false);

  useEffect(() => {
    let sound: Audio.Sound | null = null;
    if (score >= effective && !above.current) {
      above.current = true;
      onTrigger?.();
      (async () => {
        try {
          await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
          setTimeout(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => undefined), 220);
        } catch {
          /* haptics unsupported — sound will still play */
        }
        try {
          const loaded = await Audio.Sound.createAsync(require("../../assets/buzzer.mp3"));
          sound = loaded.sound;
          await sound.playAsync();
        } catch {
          /* asset not loaded */
        }
      })().catch(() => undefined);
    }
    if (score < effective) above.current = false;
    return () => {
      sound?.unloadAsync().catch(() => undefined);
    };
  }, [score, effective, onTrigger]);

  return score >= effective ? (
    <View accessibilityLabel="High-risk scam detected">
      <ErrorBanner warning message="⚠️ High-risk scam detected!" />
    </View>
  ) : null;
}
