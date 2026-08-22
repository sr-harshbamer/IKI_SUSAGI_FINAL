import React, { useEffect, useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, SafeAreaView, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import BuzzerAlert from "../components/BuzzerAlert";
import ErrorBanner from "../components/ErrorBanner";
import FreezeOverlay from "../components/FreezeOverlay";
import MessageList from "../components/MessageList";
import RiskVerdictPanel from "../components/RiskVerdictPanel";
import useLiveGuard from "../hooks/useLiveGuard";
import { useSettings } from "../context/SettingsContext";
import { useSharedText } from "../context/SharedTextContext";
import { colors, styles } from "../utils/theme";

export default function LiveGuardScreen() {
  const live = useLiveGuard();
  const { threatLimit } = useSettings();
  const { sharedText, consume } = useSharedText();
  const [draft, setDraft] = useState("");

  // If another app shared text into Iki (SEND intent → Live Guard),
  // prefill the composer so the user can review before dispatching.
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
            <FreezeOverlay visible={live.score >= threatLimit} />
          </View>
          <BuzzerAlert score={live.score} />
          <RiskVerdictPanel score={live.score} level={live.level} category={live.category} />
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
});
