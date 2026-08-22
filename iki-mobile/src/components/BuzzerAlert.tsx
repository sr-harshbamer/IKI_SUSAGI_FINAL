import { Audio } from "expo-av";
import React, { useEffect, useRef } from "react";
import { View } from "react-native";
import ErrorBanner from "./ErrorBanner";
import { THREAT_LIMIT } from "../utils/theme";

export default function BuzzerAlert({ score }: { score: number }) {
  const above = useRef(false);
  useEffect(() => { let sound: Audio.Sound | null = null; if (score >= THREAT_LIMIT && !above.current) { above.current = true; (async () => { const loaded = await Audio.Sound.createAsync(require("../../assets/buzzer.mp3")); sound = loaded.sound; await sound.playAsync(); })().catch(() => undefined); } if (score < THREAT_LIMIT) above.current = false; return () => { sound?.unloadAsync().catch(() => undefined); }; }, [score]);
  return score >= THREAT_LIMIT ? <View accessibilityLabel="High-risk scam detected"><ErrorBanner warning message="⚠️ High-risk scam detected!" /></View> : null;
}