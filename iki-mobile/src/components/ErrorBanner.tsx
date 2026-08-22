import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { colors } from "../utils/theme";

export default function ErrorBanner({ message, warning = false }: { message: string; warning?: boolean }) {
  return <View accessibilityLabel={message} style={[s.wrap, warning ? s.warning : s.error]}><Text style={s.icon}>{warning ? "⚠" : "!"}</Text><Text style={s.text}>{message}</Text></View>;
}
const s = StyleSheet.create({ wrap: { flexDirection: "row", alignItems: "flex-start", gap: 10, borderRadius: 14, padding: 14, borderWidth: 1 }, error: { backgroundColor: colors.dangerSoft, borderColor: "#FCA5A5" }, warning: { backgroundColor: "#FFF7ED", borderColor: "#FDBA74" }, icon: { color: colors.danger, fontSize: 18, fontWeight: "700" }, text: { flex: 1, color: colors.ink, fontSize: 14, lineHeight: 20, fontWeight: "600" } });