import React, { useCallback, useEffect, useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, SafeAreaView, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import BuzzerAlert from "../components/BuzzerAlert";
import ErrorBanner from "../components/ErrorBanner";
import FreezeOverlay from "../components/FreezeOverlay";
import MessageList from "../components/MessageList";
import RiskVerdictPanel from "../components/RiskVerdictPanel";
import useLiveGuard from "../hooks/useLiveGuard";
import useReverseLookup from "../hooks/useReverseLookup";
import { useDigest } from "../context/DigestContext";
import { useSettings } from "../context/SettingsContext";
import { useSharedText } from "../context/SharedTextContext";
import { useWatchlist } from "../context/WatchlistContext";
import { colors, styles } from "../utils/theme";

const DEFAULT_SENDER = "live-mobile";

export default function LiveGuardScreen() {
  const [senderId, setSenderId] = useState(DEFAULT_SENDER);
  const live = useLiveGuard(senderId);
  const { threatLimit } = useSettings();
  const { isWatched, toggle, effectiveThreshold } = useWatchlist();
  const { sharedText, consume } = useSharedText();
  const { log } = useDigest();
  const [draft, setDraft] = useState("");

  const watched = isWatched(senderId);
  const effective = effectiveThreshold(threatLimit, senderId);
  const lookup = useReverseLookup(senderId === DEFAULT_SENDER ? null : senderId);
  const lookupTone: "danger" | "warn" | null =
    lookup.result.verdict === "known_scam" ? "danger" : lookup.result.verdict === "suspicious" ? "warn" : null;

  useEffect(() => {
    if (sharedText) {
      setDraft(sharedText);
      consume();
    }
  }, [sharedText, consume]);

  const send = () => {
    if (draft.trim()) {
      live.sendMessage(draft);
      setDraft("");
    }
  };

  const onBuzzerTrigger = useCallback(() => {
    log({ source: "live", score: live.score, category: live.category, senderId, buzzer: true });
  }, [log, live.score, live.category, senderId]);

  return (
    <SafeAreaView style={styles.screen}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={styles.content}>
          <Text style={styles.label}>Live monitoring, not a checker</Text>
          <Text style={styles.title}>Live Guard</Text>
          <Text style={styles.subtitle}>Send messages as they arrive and watch Iki react over a persistent connection.</Text>
          <Text accessibilityLabel="Live connection status" style={[s.status, { color: live.connected ? colors.green : colors.muted }]}>
            {live.connected ? "● Live connection open" : "○ Connecting…"}
          </Text>
          {live.error && <ErrorBanner message={live.error} />}

          <View style={styles.card}>
            <Text style={styles.label}>Sender</Text>
            <View style={s.senderRow}>
              <TextInput
                testID="live-sender-input"
                accessibilityLabel="Sender identifier"
                value={senderId}
                onChangeText={setSenderId}
                autoCapitalize="none"
                placeholder="e.g., +919000000000 or unknown"
                placeholderTextColor={colors.muted}
                style={s.senderInput}
              />
              <Pressable
                testID="live-watchlist-toggle"
                accessibilityLabel={watched ? "Remove from watchlist" : "Add to watchlist"}
                onPress={() => toggle(senderId)}
                style={[s.watchBtn, watched ? s.watchOn : s.watchOff]}
              >
                <Text style={watched ? s.watchOnText : s.watchOffText}>{watched ? "★ Watched" : "☆ Watch"}</Text>
              </Pressable>
            </View>
            {watched && (
              <Text style={s.senderNote}>
                Stricter alerts on. Threshold lowered from {threatLimit} to {effective}.
              </Text>
            )}
            {lookupTone && (
              <View
                testID="live-sender-lookup"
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
          </View>

          <View style={[styles.card, { position: "relative" }]}>
            <View style={s.head}>
              <View>
                <Text style={s.heading}>Conversation</Text>
                <Text style={styles.subtitle}>Type a message and press send</Text>
              </View>
              <Pressable testID="live-reset-button" accessibilityLabel="Reset live guard" onPress={live.reset}>
                <Text style={s.link}>Reset</Text>
              </Pressable>
            </View>
            <MessageList messages={live.messages} />
            <View style={s.composer}>
              <TextInput
                testID="live-message-input"
                accessibilityLabel="Message input"
                value={draft}
                onChangeText={setDraft}
                onSubmitEditing={send}
                placeholder="Type the next incoming message…"
                placeholderTextColor={colors.muted}
                style={s.input}
                editable={live.connected}
                multiline
              />
              <Pressable testID="live-send-button" accessibilityLabel="Send message" onPress={send} style={styles.button}>
                <Text style={styles.buttonText}>Send</Text>
              </Pressable>
            </View>
            <FreezeOverlay visible={live.score >= effective} />
          </View>
          <BuzzerAlert score={live.score} threshold={effective} onTrigger={onBuzzerTrigger} />
          <RiskVerdictPanel
            score={live.score}
            level={live.level}
            category={live.category}
            threshold={effective}
            badge={watched ? "Watchlist" : undefined}
          />
          {live.escalated && <ErrorBanner warning message={live.escalationMessage || "Protection activated automatically."} />}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
const s = StyleSheet.create({
  status: { fontSize: 13, fontWeight: "700" },
  head: { flexDirection: "row", justifyContent: "space-between", marginBottom: 14 },
  heading: { color: colors.ink, fontSize: 18, fontWeight: "700" },
  link: { color: colors.teal, fontWeight: "700" },
  composer: { flexDirection: "row", gap: 8, marginTop: 14 },
  input: { flex: 1, minHeight: 48, borderColor: colors.border, borderWidth: 1, borderRadius: 13, paddingHorizontal: 13, paddingVertical: 10, color: colors.ink },
  senderRow: { flexDirection: "row", gap: 8, marginTop: 8 },
  senderInput: { flex: 1, minHeight: 44, borderColor: colors.border, borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, color: colors.ink, fontSize: 14 },
  watchBtn: { paddingHorizontal: 14, paddingVertical: 10, borderRadius: 12, borderWidth: 1, justifyContent: "center" },
  watchOn: { backgroundColor: colors.dangerSoft, borderColor: colors.danger },
  watchOff: { backgroundColor: "#FFFFFF", borderColor: colors.border },
  watchOnText: { color: colors.danger, fontWeight: "800", fontSize: 13 },
  watchOffText: { color: colors.muted, fontWeight: "700", fontSize: 13 },
  senderNote: { color: colors.danger, fontSize: 12, fontWeight: "600", marginTop: 8 },
  lookupPill: { marginTop: 12, borderRadius: 12, padding: 12, gap: 4, borderWidth: 1 },
  lookupDanger: { backgroundColor: colors.dangerSoft, borderColor: colors.danger },
  lookupWarn: { backgroundColor: "#FFF7ED", borderColor: "#FDBA74" },
  lookupTitle: { color: colors.ink, fontSize: 13, fontWeight: "800" },
  lookupReason: { color: colors.ink, fontSize: 12, lineHeight: 18 },
});
