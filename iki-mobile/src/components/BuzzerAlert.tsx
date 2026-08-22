import { Audio } from "expo-av";
import * as Haptics from "expo-haptics";
import React, { useEffect, useRef } from "react";
import { View } from "react-native";
import ErrorBanner from "./ErrorBanner";
import { useSettings } from "../context/SettingsContext";

export default function BuzzerAlert({ score }: { score: number }) {
  const { threatLimit } = useSettings();
  const above = useRef(false);

  useEffect(() => {
    let sound: Audio.Sound | null = null;
    if (score >= threatLimit && !above.current) {
      above.current = true;
      (async () => {
        try {
          await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
          // Short heavy pulse to complement the tone.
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
    if (score < threatLimit) above.current = false;
    return () => {
      sound?.unloadAsync().catch(() => undefined);
    };
  }, [score, threatLimit]);

  return score >= threatLimit ? (
    <View accessibilityLabel="High-risk scam detected">
      <ErrorBanner warning message="⚠️ High-risk scam detected!" />
    </View>
  ) : null;
}
