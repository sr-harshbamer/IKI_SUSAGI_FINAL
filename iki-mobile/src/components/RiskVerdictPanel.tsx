import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { colors } from "../utils/theme";
import { useSettings } from "../context/SettingsContext";

type Props = {
  score: number;
  level?: string | null;
  category?: string | null;
  /** Optional threshold override (e.g., watchlist-driven stricter cap). */
  threshold?: number;
  /** Optional extra chip rendered next to the level (e.g., "Watchlist"). */
  badge?: string;
};

export default function RiskVerdictPanel({ score, level, category, threshold, badge }: Props) {
  const { threatLimit } = useSettings();
  const effective = typeof threshold === "number" ? threshold : threatLimit;
  const danger = score >= effective;
  const mid = score >= 30 && score < effective;
  const accent = danger ? colors.danger : mid ? colors.amber : colors.green;
  return (
    <View accessibilityLabel={`Risk score ${score}`} style={[s.card, { borderTopColor: accent }]}>
      <View style={s.row}>
        <Text style={s.label}>Live risk score</Text>
        <Text style={[s.score, { color: accent }]}>
          {score}
          <Text style={s.out}>/100</Text>
        </Text>
      </View>
      <View style={s.track}>
        <View style={[s.fill, { width: `${Math.min(score, 100)}%`, backgroundColor: accent }]} />
      </View>
      <View style={s.tags}>
        {level && <Text style={[s.tag, { color: accent, borderColor: accent }]}>{level}</Text>}
        {category && category !== "No Clear Threat Detected" && <Text style={s.tag}>{category}</Text>}
        {badge && <Text style={[s.tag, s.badge]}>{badge}</Text>}
        <Text style={s.hint}>Alert threshold: {effective}</Text>
      </View>
    </View>
  );
}
const s = StyleSheet.create({
  card: { backgroundColor: colors.card, borderRadius: 18, borderWidth: 1, borderColor: colors.border, borderTopWidth: 5, padding: 18 },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  label: { color: colors.muted, fontSize: 11, fontWeight: "700", letterSpacing: 1 },
  score: { fontSize: 38, fontWeight: "800" },
  out: { color: colors.muted, fontSize: 16, fontWeight: "500" },
  track: { height: 9, backgroundColor: "#E2E8F0", borderRadius: 9, overflow: "hidden", marginTop: 14 },
  fill: { height: "100%", borderRadius: 9 },
  tags: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 14, alignItems: "center" },
  tag: { color: colors.ink, borderColor: colors.border, borderWidth: 1, borderRadius: 20, paddingHorizontal: 10, paddingVertical: 5, fontSize: 12, fontWeight: "700" },
  badge: { color: colors.danger, borderColor: colors.danger, backgroundColor: colors.dangerSoft },
  hint: { color: colors.muted, fontSize: 11, fontWeight: "600", marginLeft: 4 },
});
