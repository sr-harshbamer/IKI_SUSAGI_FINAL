import React, { useCallback } from "react";
import { Pressable, SafeAreaView, ScrollView, StyleSheet, Text, View } from "react-native";
import BuzzerAlert from "../components/BuzzerAlert";
import ErrorBanner from "../components/ErrorBanner";
import FreezeOverlay from "../components/FreezeOverlay";
import RiskVerdictPanel from "../components/RiskVerdictPanel";
import useVoiceGuard from "../hooks/useVoiceGuard";
import { useDigest } from "../context/DigestContext";
import { useSettings } from "../context/SettingsContext";
import { colors, styles } from "../utils/theme";
import { redactTranscript } from "../utils/redact";

export default function VoiceGuardScreen() {
  const voice = useVoiceGuard();
  const { threatLimit, redactTranscript: redactOn } = useSettings();
  const { log } = useDigest();

  const displayTranscript = redactOn ? redactTranscript(voice.transcript) : voice.transcript;

  const onBuzzerTrigger = useCallback(() => {
    log({
      source: "voice",
      score: voice.score,
      category: voice.evidence.length ? "Voice signal detected" : null,
      senderId: null,
      buzzer: true,
    });
  }, [log, voice.score, voice.evidence.length]);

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
            <Text testID="voice-redact-status" style={s.redactStatus}>
              {redactOn ? "🔒 Redaction on" : "🔓 Redaction off"}
            </Text>
          </View>
          <Text accessibilityLabel="Live transcription" testID="voice-transcript" style={s.transcript}>
            {displayTranscript || "Your transcript will appear here as speech is detected."}
          </Text>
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
});
