import React, { useCallback, useEffect, useState } from "react";
import { Alert, Pressable, SafeAreaView, ScrollView, Share, StyleSheet, Text, View } from "react-native";
import * as Clipboard from "expo-clipboard";
import BuzzerAlert from "../components/BuzzerAlert";
import ErrorBanner from "../components/ErrorBanner";
import FreezeOverlay from "../components/FreezeOverlay";
import RiskVerdictPanel from "../components/RiskVerdictPanel";
import useVoiceGuard from "../hooks/useVoiceGuard";
import useReverseLookup from "../hooks/useReverseLookup";
import { useAutoStart } from "../context/AutoStartContext";
import { useDigest } from "../context/DigestContext";
import { useSettings } from "../context/SettingsContext";
import { useWatchlist } from "../context/WatchlistContext";
import { colors, styles } from "../utils/theme";
import { redactTranscript } from "../utils/redact";

const MODE_LABEL: Record<string, string> = { off: "🔓 Redaction off", balanced: "🔒 Balanced", strict: "🛡 Strict" };

export default function VoiceGuardScreen() {
  const voice = useVoiceGuard();
  const { threatLimit, redactionMode } = useSettings();
  const { log } = useDigest();
  const { pending: autoStartPending, consume: consumeAutoStart, callerNumber, clearCallerNumber } = useAutoStart();
  const { isWatched, toggle: toggleWatchlist, effectiveThreshold } = useWatchlist();

  const callerWatched = callerNumber ? isWatched(callerNumber) : false;
  const effective = callerNumber ? effectiveThreshold(threatLimit, callerNumber) : threatLimit;
  const lookup = useReverseLookup(callerNumber);
  const lookupBad = lookup.result.verdict !== "clean";
  const lookupTone: "danger" | "warn" | null =
    lookup.result.verdict === "known_scam" ? "danger" : lookup.result.verdict === "suspicious" ? "warn" : null;

  // Wire the call-detection bridge → recording. Fires exactly once per
  // pending signal (consume flips the flag so we don't re-enter if the
  // user stops manually mid-call).
  useEffect(() => {
    if (autoStartPending && !voice.recording) {
      const took = consumeAutoStart();
      if (took) voice.start();
    }
  }, [autoStartPending, voice.recording, consumeAutoStart, voice.start]);

  // Tick the auto-stop countdown once per second while armed so the label
  // reflects the wall clock. Cheap: only one interval that self-clears.
  const [autoStopNow, setAutoStopNow] = useState(Date.now());
  useEffect(() => {
    if (!voice.autoStopAt) return;
    setAutoStopNow(Date.now());
    const id = setInterval(() => setAutoStopNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [voice.autoStopAt]);
  const autoStopRemaining = voice.autoStopAt ? Math.max(0, Math.ceil((voice.autoStopAt - autoStopNow) / 1000)) : null;

  const displayTranscript = redactTranscript(voice.transcript, redactionMode);
  const canShare = displayTranscript.trim().length > 0;
  const [copied, setCopied] = useState(false);

  const onBuzzerTrigger = useCallback(() => {
    log({
      source: "voice",
      score: voice.score,
      category: voice.evidence.length ? "Voice signal detected" : null,
      senderId: callerNumber,
      buzzer: true,
    });
  }, [log, voice.score, voice.evidence.length, callerNumber]);

  const onShare = useCallback(async () => {
    if (!canShare) return;
    const header = `Iki Voice Guard transcript (redaction: ${redactionMode})`;
    const body = displayTranscript;
    try {
      await Share.share({ title: "Iki transcript", message: `${header}\n\n${body}` });
    } catch {
      Alert.alert("Couldn't open share sheet", "Try again in a moment or copy the transcript manually.");
    }
  }, [canShare, displayTranscript, redactionMode]);

  const onCopy = useCallback(async () => {
    if (!canShare) return;
    try {
      await Clipboard.setStringAsync(displayTranscript);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      Alert.alert("Couldn't copy", "Clipboard access failed — try again in a moment.");
    }
  }, [canShare, displayTranscript]);

  return (
    <SafeAreaView style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.label}>Hands-free protection</Text>
        <Text style={styles.title}>Voice Guard</Text>
        <Text style={styles.subtitle}>Stream a call through Iki to catch pressure, impersonation, and requests for sensitive codes.</Text>
        {voice.platformNote && <ErrorBanner warning message={voice.platformNote} />}
        {voice.error && <ErrorBanner message={voice.error} />}
        {callerNumber && (
          <View style={[styles.card, s.callerCard, callerWatched && s.callerWatched, lookupBad && s.callerFlagged]}>
            <View style={s.callerHead}>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>Incoming call</Text>
                <Text testID="voice-caller-number" style={s.callerNumber}>{callerNumber}</Text>
                <Text style={s.callerHint}>
                  {callerWatched
                    ? `On your watchlist — alert threshold lowered from ${threatLimit} to ${effective}.`
                    : "Not on your watchlist yet."}
                </Text>
              </View>
              <View style={s.callerActions}>
                <Pressable
                  testID="voice-caller-watch"
                  accessibilityLabel={callerWatched ? "Remove caller from watchlist" : "Add caller to watchlist"}
                  onPress={() => toggleWatchlist(callerNumber)}
                  style={[s.watchBtn, callerWatched ? s.watchOn : s.watchOff]}
                >
                  <Text style={callerWatched ? s.watchOnText : s.watchOffText}>
                    {callerWatched ? "★ Watched" : "☆ Watch"}
                  </Text>
                </Pressable>
                <Pressable
                  testID="voice-caller-clear"
                  accessibilityLabel="Clear caller preview"
                  onPress={clearCallerNumber}
                >
                  <Text style={s.clearLink}>Clear</Text>
                </Pressable>
              </View>
            </View>
            {lookupTone && (
              <View
                testID="voice-caller-lookup"
                style={[s.lookupPill, lookupTone === "danger" ? s.lookupDanger : s.lookupWarn]}
              >
                <Text style={s.lookupTitle}>
                  {lookupTone === "danger" ? "🚨 Reverse lookup: known scam" : "⚠ Reverse lookup: suspicious"}
                  {lookup.loading ? " · checking community…" : ""}
                </Text>
                {lookup.result.reasons.map((reason) => (
                  <Text key={reason} style={s.lookupReason}>• {reason}</Text>
                ))}
              </View>
            )}
            {!lookupTone && lookup.loading && (
              <Text style={s.callerHint}>Checking reverse lookup…</Text>
            )}
          </View>
        )}
        <View style={[styles.card, { position: "relative" }]}>
          <Text style={styles.label}>Microphone monitor</Text>
          <Text accessibilityLabel="Voice connection status" style={s.connection}>
            {voice.recording ? "Listening live" : "Ready when you are"}
          </Text>
          {voice.recording && autoStopRemaining !== null && (
            <Text testID="voice-auto-stop-countdown" style={s.autoStop}>
              Auto-stops in {autoStopRemaining}s if the call stays quiet
            </Text>
          )}
          {voice.recording && voice.backgroundEnabled && (
            <Text testID="voice-background-status" style={s.background}>
              {voice.backgroundActive ? "🌙 Listening in background" : "Ready to keep listening when you leave the app"}
            </Text>
          )}
          <Pressable
            testID="voice-mic-button"
            accessibilityLabel={voice.recording ? "Stop microphone" : "Start microphone"}
            onPress={voice.recording ? voice.stop : voice.start}
            style={[styles.button, voice.recording && { backgroundColor: colors.danger }]}
          >
            <Text style={styles.buttonText}>{voice.recording ? "Stop Voice Guard" : "Start Voice Guard"}</Text>
          </Pressable>
          <FreezeOverlay visible={voice.score >= effective || voice.escalated} />
        </View>
        <View style={styles.card}>
          <View style={s.transcriptHead}>
            <Text style={styles.label}>Live transcription</Text>
            <Text testID="voice-redact-status" style={s.redactStatus}>{MODE_LABEL[redactionMode]}</Text>
          </View>
          <Text accessibilityLabel="Live transcription" testID="voice-transcript" style={s.transcript}>
            {displayTranscript || "Your transcript will appear here as speech is detected."}
          </Text>
          <View style={s.shareRow}>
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
            <Pressable
              testID="voice-copy-transcript"
              accessibilityLabel="Copy the redacted transcript"
              onPress={onCopy}
              disabled={!canShare}
              style={[s.copyBtn, !canShare && s.shareBtnDisabled]}
            >
              <Text style={[s.copyBtnText, !canShare && s.shareBtnTextDisabled]}>{copied ? "Copied ✓" : "Copy"}</Text>
            </Pressable>
          </View>
          {canShare && redactionMode === "off" && (
            <Text style={s.warn}>
              Redaction is off — the shared text may contain raw phone numbers or codes. Turn on Balanced or Strict in Settings first.
            </Text>
          )}
        </View>
        <BuzzerAlert score={voice.score} threshold={effective} onTrigger={onBuzzerTrigger} />
        <RiskVerdictPanel
          score={voice.score}
          level={voice.level}
          category={voice.evidence.length ? "Voice signal detected" : null}
          threshold={effective}
          badge={callerWatched ? "Watchlist" : undefined}
        />
      </ScrollView>
    </SafeAreaView>
  );
}
const s = StyleSheet.create({
  connection: { color: colors.ink, fontSize: 22, fontWeight: "700", marginVertical: 16 },
  autoStop: { color: colors.muted, fontSize: 12, fontWeight: "600", marginTop: -8, marginBottom: 10 },
  background: { color: colors.teal, fontSize: 12, fontWeight: "700", marginTop: -6, marginBottom: 10 },
  transcript: { color: colors.ink, fontSize: 16, lineHeight: 24, marginTop: 12 },
  transcriptHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  redactStatus: { color: colors.muted, fontSize: 11, fontWeight: "700", letterSpacing: 0.5 },
  callerCard: { borderLeftWidth: 4, borderLeftColor: colors.teal },
  callerWatched: { borderLeftColor: colors.danger, backgroundColor: colors.dangerSoft },
  callerFlagged: { borderLeftColor: colors.danger },
  lookupPill: { marginTop: 14, borderRadius: 12, padding: 12, gap: 4, borderWidth: 1 },
  lookupDanger: { backgroundColor: colors.dangerSoft, borderColor: colors.danger },
  lookupWarn: { backgroundColor: "#FFF7ED", borderColor: "#FDBA74" },
  lookupTitle: { color: colors.ink, fontSize: 13, fontWeight: "800" },
  lookupReason: { color: colors.ink, fontSize: 12, lineHeight: 18 },
  callerHead: { flexDirection: "row", alignItems: "center", gap: 12 },
  callerNumber: { color: colors.ink, fontSize: 22, fontWeight: "800", marginTop: 4 },
  callerHint: { color: colors.muted, fontSize: 12, marginTop: 6, lineHeight: 18 },
  callerActions: { alignItems: "flex-end", gap: 10 },
  watchBtn: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 12, borderWidth: 1 },
  watchOn: { backgroundColor: "#FFFFFF", borderColor: colors.danger },
  watchOff: { backgroundColor: "#FFFFFF", borderColor: colors.border },
  watchOnText: { color: colors.danger, fontWeight: "800", fontSize: 13 },
  watchOffText: { color: colors.muted, fontWeight: "700", fontSize: 13 },
  clearLink: { color: colors.teal, fontWeight: "700", fontSize: 12 },
  shareBtn: { flex: 1, marginTop: 14, borderRadius: 12, paddingVertical: 12, alignItems: "center", backgroundColor: colors.tealSoft, borderWidth: 1, borderColor: colors.teal },
  shareBtnDisabled: { backgroundColor: "#F1F5F9", borderColor: colors.border },
  shareBtnText: { color: colors.teal, fontWeight: "800", fontSize: 14 },
  shareBtnTextDisabled: { color: colors.muted },
  shareRow: { flexDirection: "row", gap: 8, alignItems: "stretch" },
  copyBtn: { marginTop: 14, borderRadius: 12, paddingVertical: 12, paddingHorizontal: 18, alignItems: "center", justifyContent: "center", backgroundColor: "#FFFFFF", borderWidth: 1, borderColor: colors.teal },
  copyBtnText: { color: colors.teal, fontWeight: "800", fontSize: 14 },
  warn: { color: colors.amber, fontSize: 12, fontWeight: "600", marginTop: 8, lineHeight: 18 },
});
