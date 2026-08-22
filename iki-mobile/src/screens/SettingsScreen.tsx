import React, { useEffect, useState } from "react";
import { SafeAreaView, ScrollView, StyleSheet, Text, View, Pressable, Alert } from "react-native";
import { useSettings } from "../context/SettingsContext";
import { colors, styles } from "../utils/theme";

const PRESETS = [50, 60, 70, 80, 90];

export default function SettingsScreen() {
  const { threatLimit, setThreatLimit, minThreshold, maxThreshold, defaultThreshold, loaded } = useSettings();
  const [draft, setDraft] = useState(threatLimit);

  useEffect(() => {
    if (loaded) setDraft(threatLimit);
  }, [threatLimit, loaded]);

  const apply = async (value: number) => {
    const clamped = Math.min(maxThreshold, Math.max(minThreshold, value));
    setDraft(clamped);
    await setThreatLimit(clamped);
  };

  const nudge = (delta: number) => apply(draft + delta);

  const reset = () =>
    Alert.alert("Reset threshold", `Restore the default of ${defaultThreshold}?`, [
      { text: "Cancel", style: "cancel" },
      { text: "Reset", style: "destructive", onPress: () => apply(defaultThreshold) },
    ]);

  return (
    <SafeAreaView style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.label}>Personal tuning</Text>
        <Text style={styles.title}>Settings</Text>
        <Text style={styles.subtitle}>Choose the score at which Iki triggers the buzzer, warning banner, and freeze overlay.</Text>

        <View style={styles.card}>
          <Text style={styles.label}>Alert threshold</Text>
          <Text testID="settings-threshold-value" style={s.value}>{draft}<Text style={s.suffix}>/100</Text></Text>
          <Text style={s.range}>Allowed range: {minThreshold} – {maxThreshold}</Text>

          <View style={s.steppers}>
            <Pressable testID="settings-decrement" accessibilityLabel="Lower threshold" onPress={() => nudge(-5)} style={s.stepper}>
              <Text style={s.stepperText}>−5</Text>
            </Pressable>
            <Pressable testID="settings-increment" accessibilityLabel="Raise threshold" onPress={() => nudge(5)} style={s.stepper}>
              <Text style={s.stepperText}>+5</Text>
            </Pressable>
          </View>

          <Text style={s.presetLabel}>Presets</Text>
          <View style={s.presets}>
            {PRESETS.map((preset) => (
              <Pressable
                key={preset}
                testID={`settings-preset-${preset}`}
                accessibilityLabel={`Set threshold to ${preset}`}
                onPress={() => apply(preset)}
                style={[s.preset, draft === preset && s.presetActive]}
              >
                <Text style={[s.presetText, draft === preset && s.presetTextActive]}>{preset}</Text>
              </Pressable>
            ))}
          </View>

          <Pressable testID="settings-reset" accessibilityLabel="Reset threshold" onPress={reset} style={[styles.button, s.resetBtn]}>
            <Text style={styles.buttonText}>Reset to default ({defaultThreshold})</Text>
          </Pressable>
        </View>

        <View style={styles.card}>
          <Text style={s.heading}>How it works</Text>
          <Text style={styles.subtitle}>
            Below 30 is Safe (green), 30 to just under your threshold is Suspicious (amber), and reaching your threshold triggers High Risk (red) with the buzzer and freeze overlay in both Live Guard and Voice Guard.
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  value: { color: colors.ink, fontSize: 56, fontWeight: "800", marginTop: 8 },
  suffix: { color: colors.muted, fontSize: 20, fontWeight: "500" },
  range: { color: colors.muted, fontSize: 12, marginTop: 4 },
  steppers: { flexDirection: "row", gap: 12, marginTop: 14 },
  stepper: { flex: 1, backgroundColor: colors.tealSoft, borderRadius: 12, paddingVertical: 12, alignItems: "center" },
  stepperText: { color: colors.teal, fontWeight: "800", fontSize: 16 },
  presetLabel: { color: colors.muted, fontSize: 11, fontWeight: "700", letterSpacing: 1, marginTop: 18, marginBottom: 8, textTransform: "uppercase" },
  presets: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  preset: { borderWidth: 1, borderColor: colors.border, borderRadius: 20, paddingHorizontal: 14, paddingVertical: 8 },
  presetActive: { backgroundColor: colors.teal, borderColor: colors.teal },
  presetText: { color: colors.ink, fontWeight: "700", fontSize: 13 },
  presetTextActive: { color: "#FFFFFF" },
  resetBtn: { marginTop: 18, backgroundColor: colors.muted },
  heading: { color: colors.ink, fontSize: 17, fontWeight: "700", marginBottom: 8 },
});
