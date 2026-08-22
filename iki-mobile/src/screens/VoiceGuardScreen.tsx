import React, { useCallback } from "react";
import { Alert, Pressable, SafeAreaView, ScrollView, Share, StyleSheet, Text, View } from "react-native";
import BuzzerAlert from "../components/BuzzerAlert";
import ErrorBanner from "../components/ErrorBanner";
import FreezeOverlay from "../components/FreezeOverlay";
import RiskVerdictPanel from "../components/RiskVerdictPanel";
import useVoiceGuard from "../hooks/useVoiceGuard";
import { useDigest } from "../context/DigestContext";
import { useSettings } from "../context/SettingsContext";
import { colors, styles } from "../utils/theme";
import { redactTranscript } from "../utils/redact";

const MODE_LABEL: Record<string, string> = { off: "🔓 Redaction off", balanced: "🔒 Balanced", strict: "🛡 Strict" };

export default function VoiceGuardScreen() {
  const voice = useVoiceGuard();
  const { threatLimit, redactionMode } = useSettings();
  const { log } = useDigest();

  const displayTranscript = redactTranscript(voice.transcript, redactionMode);
  const canShare = displayTranscript.trim().length > 0;

  const onBuzzerTrigger = useCallback(() => {
    log({
      source: "voice",
      score: voice.score,
      category: voice.evidence.length ? "Voice signal detected" : null,
      senderId: null,
      buzzer: true,
    });
  }, [log, voice.score, voice.evidence.length]);

  const onShare = useCallback(async () => {
    if (!canShare) return;
    // Always share the current display string — whatever redaction mode is
    // active shapes what leaves the device. Keep the header line so the
    // recipient understands what they're looking at.
    const header = `Iki Voice Guard transcript (redaction: ${redactionMode})`;
    const body = displayTranscript;
    try {
      await Share.share({ title: "Iki transcript", message: `${header}\n\n${body}` });
    } catch {
      Alert.alert("Couldn't open share sheet", "Try again in a moment or copy the transcript manually.");
    }
  }, [canShare, displayTranscript, redactionMode]);

  return (
    <SafeAreaView style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.label}>Hands-free protection</Text>
        <Text style={styles.title}>Voice Guard</Text>
        <Text style={styles.subtitle}>Stream a call through Iki to catch pressure, impersonation, and requests for sensitive codes.</Text>
        {voice.platformNote && <ErrorBanner warning message={voice.platformNote} />}
        {voice.error && <ErrorBanner message={voice.error} />}
        <View style={[styles.card, { position: "relative" }]}>
          <Text style={styles.label}>Microphone monitor</Text>
          <Text accessibilityLabel="Voice connection status" style={s.connection}>
            {voice.recording ? "Listening live" : "Ready when you are"}
          </Text>
          <Pressable
            testID="voice-mic-button"
            accessibilityLabel={voice.recording ? "Stop microphone" : "Start microphone"}
            onPress={voice.recording ? voice.stop : voice.start}
            style={[styles.button, voice.recording && { backgroundColor: colors.danger }]}
          >
            <Text style={styles.buttonText}>{voice.recording ? "Stop Voice Guard" : "Start Voice Guard"}</Text>
          </Pressable>
          <FreezeOverlay visible={voice.score >= threatLimit || voice.escalated} />
        </View>
        <View style={styles.card}>
          <View style={s.transcriptHead}>
            <Text style={styles.label}>Live transcription</Text>
            <Text testID="voice-redact-status" style={s.redactStatus}>{MODE_LABEL[redactionMode]}</Text>
          </View>
          <Text accessibilityLabel="Live transcription" testID="voice-transcript" style={s.transcript}>
            {displayTranscript || "Your transcript will appear here as speech is detected."}
          </Text>
          <Pressable
            testID="voice-share-transcript"
            accessibilityLabel="Share the redacted transcript"
            onPress={onShare}
            disabled={!canShare}
            style={[s.shareBtn, !canShare && s.shareBtnDisabled]}
          >
            <Text style={[s.shareBtnText, !canShare && s.shareBtnTextDisabled]}>
              {canShare ? "Share safe screenshot" : "Nothing to share yet"}
            </Text>
          </Pressable>
          {canShare && redactionMode === "off" && (
            <Text style={s.warn}>
              Redaction is off — the shared text may contain raw phone numbers or codes. Turn on Balanced or Strict in Settings first.
            </Text>
          )}
        </View>
        <BuzzerAlert score={voice.score} onTrigger={onBuzzerTrigger} />
        <RiskVerdictPanel
          score={voice.score}
          level={voice.level}
          category={voice.evidence.length ? "Voice signal detected" : null}
        />
      </ScrollView>
    </SafeAreaView>
  );
}
const s = StyleSheet.create({
  connection: { color: colors.ink, fontSize: 22, fontWeight: "700", marginVertical: 16 },
  transcript: { color: colors.ink, fontSize: 16, lineHeight: 24, marginTop: 12 },
  transcriptHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  redactStatus: { color: colors.muted, fontSize: 11, fontWeight: "700", letterSpacing: 0.5 },
  shareBtn: { marginTop: 14, borderRadius: 12, paddingVertical: 12, alignItems: "center", backgroundColor: colors.tealSoft, borderWidth: 1, borderColor: colors.teal },
  shareBtnDisabled: { backgroundColor: "#F1F5F9", borderColor: colors.border },
  shareBtnText: { color: colors.teal, fontWeight: "800", fontSize: 14 },
  shareBtnTextDisabled: { color: colors.muted },
  warn: { color: colors.amber, fontSize: 12, fontWeight: "600", marginTop: 8, lineHeight: 18 },
});
