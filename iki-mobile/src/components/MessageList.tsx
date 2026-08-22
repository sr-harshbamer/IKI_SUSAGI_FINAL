import React from "react";
import { FlatList, StyleSheet, Text, View } from "react-native";
import { colors } from "../utils/theme";
export default function MessageList({ messages }: { messages: { id: number; text: string }[] }) {
  return <View style={s.box}><FlatList data={messages} keyExtractor={(m) => String(m.id)} ListEmptyComponent={<Text style={s.empty}>No messages yet — type one below.</Text>} renderItem={({ item }) => <Text accessibilityLabel={item.text} style={s.message}>{item.text}</Text>} /></View>;
}
const s = StyleSheet.create({ box: { minHeight: 230, maxHeight: 330, backgroundColor: "#0F172A", borderRadius: 15, padding: 14 }, empty: { color: "#94A3B8", textAlign: "center", marginTop: 100, fontSize: 13 }, message: { alignSelf: "flex-start", backgroundColor: "#1E293B", color: "#F8FAFC", borderRadius: 15, borderTopLeftRadius: 4, padding: 12, marginBottom: 8, maxWidth: "90%", fontSize: 14 } });