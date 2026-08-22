import React, { useEffect, useRef, useState } from "react";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import ErrorBanner from "./ErrorBanner";
import FreezeOverlay from "./FreezeOverlay";
import { colors } from "../utils/theme";
import { fireBuzzerFx } from "../utils/buzzerFx";

const AUTO_DISMISS_MS = 3500;

type Props = {
  visible: boolean;
  onClose: () => void;
};

export default function TestAlertModal({ visible, onClose }: Props) {
  const [remaining, setRemaining] = useState(AUTO_DISMISS_MS);
  const cleanupRef = useRef<null | (() => Promise<void>)>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Fire the exact same haptics + buzzer stack a real alert uses.
  useEffect(() => {
    if (!visible) return;
    setRemaining(AUTO_DISMISS_MS);
    fireBuzzerFx()
      .then((cleanup) => {
        cleanupRef.current = cleanup;
      })
      .catch(() => undefined);
    const started = Date.now();
    timerRef.current = setInterval(() => {
      const elapsed = Date.now() - started;
      const next = Math.max(0, AUTO_DISMISS_MS - elapsed);
      setRemaining(next);
      if (next === 0) onClose();
    }, 100);
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      timerRef.current = null;
      cleanupRef.current?.().catch(() => undefined);
      cleanupRef.current = null;
    };
  }, [visible, onClose]);

  return (
    <Modal transparent visible={visible} animationType="fade" onRequestClose={onClose}>
      <View style={s.backdrop}>
        <View style={s.card}>
          <Text style={s.title}>Demo alert</Text>
          <Text style={s.body}>This is what Iki does when a real scam score crosses your threshold — buzzer, vibration, warning banner, and freeze overlay. No message was actually flagged.</Text>
          <ErrorBanner warning message="⚠️ High-risk scam detected!" />
          <View style={s.freezeSlot}>
            <FreezeOverlay visible />
          </View>
          <Pressable testID="test-alert-dismiss" accessibilityLabel="Dismiss demo alert" onPress={onClose} style={s.dismiss}>
            <Text style={s.dismissText}>Dismiss ({Math.ceil(remaining / 1000)}s)</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "rgba(15,23,42,0.55)", justifyContent: "center", padding: 20 },
  card: { backgroundColor: "#FFFFFF", borderRadius: 22, padding: 22, gap: 14 },
  title: { color: colors.ink, fontSize: 22, fontWeight: "800" },
  body: { color: colors.muted, fontSize: 14, lineHeight: 21 },
  freezeSlot: { height: 180, position: "relative", borderRadius: 18, overflow: "hidden" },
  dismiss: { backgroundColor: colors.ink, borderRadius: 12, paddingVertical: 12, alignItems: "center" },
  dismissText: { color: "#FFFFFF", fontWeight: "800", fontSize: 14 },
});
