import React, { useEffect, useMemo, useState } from "react";
import { SafeAreaView, ScrollView, StyleSheet, Text, View, Pressable, Alert } from "react-native";
import ErrorBanner from "../components/ErrorBanner";
import { useDigest } from "../context/DigestContext";
import { fetchEscalations, fetchHistory, fetchInsights } from "../utils/api";
import { colors, styles } from "../utils/theme";

function friendlyDate(ts: number): string {
  const d = new Date(ts);
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function WeeklyDigestCard() {
  const { weekSummary, clear, events } = useDigest();
  const summary = useMemo(() => weekSummary(), [weekSummary, events.length]);
  const range = `${friendlyDate(summary.startTs)} – ${friendlyDate(summary.endTs)}`;
  const confirmClear = () =>
    Alert.alert("Clear digest history?", "This removes the last two weeks of alert events stored on this device.", [
      { text: "Cancel", style: "cancel" },
      { text: "Clear", style: "destructive", onPress: () => clear() },
    ]);

  const empty = summary.total === 0;
  return (
    <View testID="weekly-digest-card" style={styles.card}>
      <View style={s.head}>
        <View style={{ flex: 1 }}>
          <Text style={styles.label}>Weekly safety digest</Text>
          <Text style={s.range}>{range}</Text>
        </View>
        {!empty && (
          <Pressable testID="digest-clear" accessibilityLabel="Clear digest history" onPress={confirmClear}>
            <Text style={s.link}>Clear</Text>
          </Pressable>
        )}
      </View>
      {empty ? (
        <Text style={styles.subtitle}>
          Nothing alerted this week — a quiet week is a good week. Send suspicious messages in Live Guard or run a call through Voice Guard to see this fill in.
        </Text>
      ) : (
        <>
          <View style={s.grid}>
            <Stat label="Alerts triggered" value={summary.total} />
            <Stat label="Buzzers fired" value={summary.buzzers} accent />
            <Stat label="Top score" value={summary.topScore} />
          </View>
          {summary.byCategory.length > 0 && (
            <View style={{ marginTop: 16 }}>
              <Text style={s.sectionLabel}>Most common threats</Text>
              {summary.byCategory.slice(0, 4).map((c) => (
                <Row key={c.category} label={c.category} value={c.count} />
              ))}
            </View>
          )}
          {summary.bySource.length > 0 && (
            <View style={{ marginTop: 16 }}>
              <Text style={s.sectionLabel}>Where they came in</Text>
              {summary.bySource.map((c) => (
                <Row key={c.source} label={c.source === "live" ? "Live Guard" : "Voice Guard"} value={c.count} />
              ))}
            </View>
          )}
        </>
      )}
    </View>
  );
}

function AlertHistoryCard() {
  const { events } = useDigest();
  const recent = events.filter((e) => e.buzzer).slice(0, 5);
  if (recent.length === 0) {
    return (
      <View testID="alert-history-card" style={styles.card}>
        <Text style={styles.label}>Recent alerts</Text>
        <Text style={styles.subtitle}>No buzzer events yet. As Iki catches scam signals, the five most recent will land here for quick recall.</Text>
      </View>
    );
  }
  return (
    <View testID="alert-history-card" style={styles.card}>
      <Text style={styles.label}>Recent alerts</Text>
      <Text style={s.section}>Last {recent.length} buzzer{recent.length === 1 ? "" : "s"}</Text>
      {recent.map((event, idx) => (
        <View key={event.id} style={[s.alertRow, idx === recent.length - 1 && s.alertRowLast]}>
          <View style={{ flex: 1 }}>
            <Text style={s.alertMeta}>
              {event.source === "live" ? "Live Guard" : "Voice Guard"} · {friendlyDateTime(event.ts)}
            </Text>
            <Text style={s.alertSender}>{event.senderId || "Unknown sender"}</Text>
            {event.category && event.category !== "No Clear Threat Detected" && (
              <Text style={s.alertCategory}>{event.category}</Text>
            )}
          </View>
          <Text style={s.alertScore}>{event.score}<Text style={s.alertScoreOut}>/100</Text></Text>
        </View>
      ))}
    </View>
  );
}

function friendlyDateTime(ts: number): string {
  const d = new Date(ts);
  return `${d.toLocaleDateString(undefined, { month: "short", day: "numeric" })} · ${d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}`;
}

export default function InsightsScreen() {
  const [data, setData] = useState<any>(null);
  const [history, setHistory] = useState<any[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([fetchInsights(), fetchHistory(), fetchEscalations()])
      .then(([i, h, e]) => {
        setData({ ...i, escalations: e });
        setHistory(h);
      })
      .catch((e) => setError(e instanceof Error ? e.message : "Failed to load insights"));
  }, []);

  return (
    <SafeAreaView style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.label}>Safety Insights</Text>
        <Text style={styles.title}>What Iki is seeing</Text>
        <Text style={styles.subtitle}>Your weekly digest first, then a privacy-minimal view of recent threat patterns and analysis volume.</Text>

        <WeeklyDigestCard />
        <AlertHistoryCard />

        {error && <ErrorBanner message={error} />}
        {data ? (
          <>
            <View style={s.grid}>
              <Stat label="Total analyses" value={data.total_analyses} />
              <Stat
                label="High-risk"
                value={(data.by_level || [])
                  .filter((x: any) => ["High Risk", "Likely Scam"].includes(x.level))
                  .reduce((a: number, x: any) => a + x.count, 0)}
              />
            </View>
            <Section title="Threat categories">
              {(data.by_category || []).map((x: any) => (
                <Row key={x.category} label={x.category} value={x.count} />
              ))}
            </Section>
            <Section title="Most common red flags">
              {(data.top_signals || []).map((x: any) => (
                <Row key={x.signal_id} label={x.signal_id.replaceAll("_", " ")} value={x.count} />
              ))}
            </Section>
            <Section title="Recent analyses">
              {history.slice(0, 6).map((x, i) => (
                <Text accessibilityLabel={x.preview} key={i} style={s.history}>
                  {x.risk_level} · {x.threat_category}
                  {"\n"}
                  {x.preview}
                </Text>
              ))}
            </Section>
          </>
        ) : (
          !error && <Text style={styles.subtitle}>Loading insights…</Text>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function Stat({ label, value, accent = false }: { label: string; value: number; accent?: boolean }) {
  return (
    <View style={[s.stat, accent && s.statAccent]}>
      <Text style={styles.label}>{label}</Text>
      <Text style={[s.number, accent && s.numberAccent]}>{value}</Text>
    </View>
  );
}
function Section({ title, children }: any) {
  return (
    <View style={styles.card}>
      <Text style={s.section}>{title}</Text>
      {children}
    </View>
  );
}
function Row({ label, value }: any) {
  return (
    <View style={s.row}>
      <Text style={s.rowLabel} numberOfLines={1}>{label}</Text>
      <Text style={s.value}>{value}</Text>
    </View>
  );
}
const s = StyleSheet.create({
  head: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", marginBottom: 12 },
  range: { color: colors.muted, fontSize: 12, marginTop: 4 },
  link: { color: colors.teal, fontWeight: "700" },
  grid: { flexDirection: "row", gap: 12 },
  stat: { flex: 1, backgroundColor: colors.tealSoft, borderRadius: 18, padding: 16 },
  statAccent: { backgroundColor: colors.dangerSoft },
  number: { color: colors.teal, fontSize: 28, fontWeight: "800", marginTop: 6 },
  numberAccent: { color: colors.danger },
  sectionLabel: { color: colors.muted, fontSize: 11, fontWeight: "700", letterSpacing: 1, textTransform: "uppercase", marginBottom: 6 },
  section: { color: colors.ink, fontSize: 17, fontWeight: "700", marginBottom: 12 },
  row: { flexDirection: "row", justifyContent: "space-between", borderBottomColor: colors.border, borderBottomWidth: 1, paddingVertical: 10 },
  rowLabel: { color: colors.ink, textTransform: "capitalize", flex: 1, marginRight: 12 },
  value: { color: colors.teal, fontWeight: "800" },
  history: { color: colors.ink, borderBottomColor: colors.border, borderBottomWidth: 1, paddingVertical: 10, lineHeight: 21 },
  alertRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 10, borderBottomColor: colors.border, borderBottomWidth: 1 },
  alertRowLast: { borderBottomWidth: 0 },
  alertMeta: { color: colors.muted, fontSize: 11, fontWeight: "700", letterSpacing: 0.5, textTransform: "uppercase" },
  alertSender: { color: colors.ink, fontSize: 15, fontWeight: "700", marginTop: 2 },
  alertCategory: { color: colors.muted, fontSize: 12, marginTop: 2 },
  alertScore: { color: colors.danger, fontSize: 22, fontWeight: "800" },
  alertScoreOut: { color: colors.muted, fontSize: 11, fontWeight: "500" },
});
