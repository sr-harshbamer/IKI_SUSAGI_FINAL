import React, { useEffect, useState } from "react";
import { SafeAreaView, ScrollView, StyleSheet, Text, View, Pressable, Alert, TextInput, Switch } from "react-native";
import TestAlertModal from "../components/TestAlertModal";
import { useSettings, RedactionMode, VOICE_AUTO_STOP_OPTIONS, VoiceAutoStopSeconds } from "../context/SettingsContext";
import { useWatchlist } from "../context/WatchlistContext";
import { colors, styles } from "../utils/theme";

const PRESETS = [50, 60, 70, 80, 90];
const REDACTION_MODES: { key: RedactionMode; label: string; hint: string }[] = [
  { key: "off", label: "Off", hint: "No redaction — see the raw transcript." },
  { key: "balanced", label: "Balanced", hint: "Bleep phones, OTPs, cards, UPIs, IBANs, CVVs." },
  { key: "strict", label: "Strict", hint: "Balanced plus emails, money, refs, and any 3-digit run." },
];

function autoStopLabel(value: VoiceAutoStopSeconds): string {
  if (value === 0) return "Off";
  if (value < 60) return `${value}s`;
  return `${value / 60}m`;
}

export default function SettingsScreen() {
  const {
    threatLimit,
    setThreatLimit,
    minThreshold,
    maxThreshold,
    defaultThreshold,
    redactionMode,
    setRedactionMode,
    voiceAutoStopSeconds,
    setVoiceAutoStopSeconds,
    backgroundListening,
    setBackgroundListening,
    autoStartOnCall,
    setAutoStartOnCall,
    loaded,
  } = useSettings();
  const { entries, add, remove } = useWatchlist();
  const [draft, setDraft] = useState(threatLimit);
  const [watchDraft, setWatchDraft] = useState("");
  const [demoVisible, setDemoVisible] = useState(false);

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

  const submitWatch = async () => {
    if (watchDraft.trim()) {
      await add(watchDraft);
      setWatchDraft("");
    }
  };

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
          <Text style={s.heading}>Transcript redaction</Text>
          <Text style={styles.subtitle}>Pick how aggressively Iki bleeps sensitive content in Voice Guard's live transcript.</Text>
          <View style={s.segments}>
            {REDACTION_MODES.map((mode) => {
              const active = redactionMode === mode.key;
              return (
                <Pressable
                  key={mode.key}
                  testID={`settings-redaction-${mode.key}`}
                  accessibilityLabel={`Set redaction to ${mode.label}`}
                  onPress={() => setRedactionMode(mode.key)}
                  style={[s.segment, active && s.segmentActive]}
                >
                  <Text style={[s.segmentText, active && s.segmentTextActive]}>{mode.label}</Text>
                </Pressable>
              );
            })}
          </View>
          <Text testID="settings-redaction-hint" style={s.modeHint}>
            {REDACTION_MODES.find((m) => m.key === redactionMode)?.hint}
          </Text>
        </View>

        <View style={styles.card}>
          <Text style={s.heading}>Watchlist contacts</Text>
          <Text style={styles.subtitle}>When a Live Guard message comes from a watched sender, Iki lowers the alert threshold by 20 so alerts fire sooner.</Text>
          <View style={s.senderRow}>
            <TextInput
              testID="settings-watch-input"
              accessibilityLabel="Watchlist sender"
              value={watchDraft}
              onChangeText={setWatchDraft}
              onSubmitEditing={submitWatch}
              autoCapitalize="none"
              placeholder="+919000000000 or unknown-id"
              placeholderTextColor={colors.muted}
              style={s.senderInput}
            />
            <Pressable testID="settings-watch-add" accessibilityLabel="Add to watchlist" onPress={submitWatch} style={s.addBtn}>
              <Text style={s.addBtnText}>Add</Text>
            </Pressable>
          </View>
          {entries.length === 0 ? (
            <Text style={s.empty}>No senders on your watchlist yet.</Text>
          ) : (
            <View style={{ marginTop: 12, gap: 8 }}>
              {entries.map((entry) => (
                <View key={entry} style={s.entry}>
                  <Text style={s.entryText} numberOfLines={1}>{entry}</Text>
                  <Pressable
                    testID={`settings-watch-remove-${entry}`}
                    accessibilityLabel={`Remove ${entry}`}
                    onPress={() => remove(entry)}
                  >
                    <Text style={s.remove}>Remove</Text>
                  </Pressable>
                </View>
              ))}
            </View>
          )}
        </View>

        <View style={styles.card}>
          <Text style={s.heading}>Voice auto-stop</Text>
          <Text style={styles.subtitle}>Automatically end Voice Guard after a stretch of silence so it doesn't burn battery once the call is over. The countdown resets whenever Iki hears speech.</Text>
          <View style={s.segments}>
            {VOICE_AUTO_STOP_OPTIONS.map((option) => {
              const active = voiceAutoStopSeconds === option;
              return (
                <Pressable
                  key={option}
                  testID={`settings-auto-stop-${option}`}
                  accessibilityLabel={`Voice auto-stop ${option === 0 ? "off" : `${option} seconds`}`}
                  onPress={() => setVoiceAutoStopSeconds(option)}
                  style={[s.segment, active && s.segmentActive]}
                >
                  <Text style={[s.segmentText, active && s.segmentTextActive]}>{autoStopLabel(option)}</Text>
                </Pressable>
              );
            })}
          </View>
          <Text style={s.modeHint}>
            {voiceAutoStopSeconds === 0
              ? "Off — Voice Guard runs until you stop it manually."
              : `Iki will stop listening ${autoStopLabel(voiceAutoStopSeconds)} after the last word it hears.`}
          </Text>
        </View>

        <View style={styles.card}>
          <View style={s.row}>
            <View style={{ flex: 1 }}>
              <Text style={s.heading}>Background listening</Text>
              <Text style={styles.subtitle}>Keep Voice Guard live even when Iki is minimised or the phone screen is off, so a call in another app is still analysed.</Text>
            </View>
            <Switch
              testID="settings-background-toggle"
              accessibilityLabel="Toggle background listening"
              value={backgroundListening}
              onValueChange={setBackgroundListening}
              trackColor={{ true: colors.teal, false: colors.border }}
              thumbColor="#FFFFFF"
            />
          </View>
          <Text style={s.modeHint}>
            {backgroundListening
              ? "iOS uses the background audio entitlement. Android shows an ongoing notification while listening — dev-client build recommended."
              : "Off — Voice Guard pauses the moment the app is backgrounded."}
          </Text>
        </View>

        <View style={styles.card}>
          <View style={s.row}>
            <View style={{ flex: 1 }}>
              <Text style={s.heading}>Auto-start on incoming call</Text>
              <Text style={styles.subtitle}>Let Iki notice when the phone rings and start Voice Guard automatically, so you don't have to open the app mid-call.</Text>
            </View>
            <Switch
              testID="settings-auto-call-toggle"
              accessibilityLabel="Toggle auto-start on incoming call"
              value={autoStartOnCall}
              onValueChange={setAutoStartOnCall}
              trackColor={{ true: colors.teal, false: colors.border }}
              thumbColor="#FFFFFF"
            />
          </View>
          <Text style={s.modeHint}>
            {autoStartOnCall
              ? "Needs a dev-client build — Android grants Phone State access on first ring; iOS uses CallKit's observer."
              : "Off — you'll start Voice Guard manually."}
          </Text>
        </View>

        <View style={styles.card}>
          <Text style={s.heading}>Silent test alert</Text>
          <Text style={styles.subtitle}>Preview exactly what a real high-risk alert looks and feels like — buzzer, vibration, warning banner, and freeze overlay — without a real scam.</Text>
          <Pressable
            testID="settings-run-demo-alert"
            accessibilityLabel="Run a demo alert"
            onPress={() => setDemoVisible(true)}
            style={[styles.button, s.demoBtn]}
          >
            <Text style={styles.buttonText}>Run a demo alert</Text>
          </Pressable>
        </View>

        <View style={styles.card}>
          <Text style={s.heading}>How the threshold works</Text>
          <Text style={styles.subtitle}>
            Below 30 is Safe (green), 30 to just under your threshold is Suspicious (amber), and reaching your threshold triggers High Risk (red) with the buzzer, haptics, and freeze overlay in both Live Guard and Voice Guard.
          </Text>
        </View>
      </ScrollView>
      <TestAlertModal visible={demoVisible} onClose={() => setDemoVisible(false)} />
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
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  segments: { flexDirection: "row", gap: 8, marginTop: 14 },
  segment: { flex: 1, borderWidth: 1, borderColor: colors.border, borderRadius: 12, paddingVertical: 10, alignItems: "center", backgroundColor: "#FFFFFF" },
  segmentActive: { backgroundColor: colors.teal, borderColor: colors.teal },
  segmentText: { color: colors.ink, fontWeight: "700", fontSize: 13 },
  segmentTextActive: { color: "#FFFFFF" },
  modeHint: { color: colors.muted, fontSize: 12, marginTop: 10, lineHeight: 18 },
  demoBtn: { marginTop: 14, backgroundColor: colors.danger },
  senderRow: { flexDirection: "row", gap: 8, marginTop: 12 },
  senderInput: { flex: 1, minHeight: 44, borderColor: colors.border, borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, color: colors.ink, fontSize: 14 },
  addBtn: { paddingHorizontal: 18, borderRadius: 12, backgroundColor: colors.teal, justifyContent: "center" },
  addBtnText: { color: "#FFFFFF", fontWeight: "800", fontSize: 14 },
  empty: { color: colors.muted, fontSize: 13, marginTop: 12 },
  entry: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", backgroundColor: "#FFFFFF", borderColor: colors.border, borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10 },
  entryText: { color: colors.ink, fontWeight: "700", flex: 1, marginRight: 12 },
  remove: { color: colors.danger, fontWeight: "700", fontSize: 13 },
});
