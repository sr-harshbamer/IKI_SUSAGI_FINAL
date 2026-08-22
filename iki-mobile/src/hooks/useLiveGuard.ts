import { useCallback, useEffect, useRef, useState } from "react";
import { WS_BASE } from "../utils/api";

export type LiveState = {
  connected: boolean;
  messages: { id: number; text: string }[];
  score: number;
  level: string | null;
  category: string | null;
  signals: any[];
  decisionRisk: any;
  attackForecast: any;
  escalated: boolean;
  escalationMessage: string | null;
  semanticPending: boolean;
  error: string | null;
};
const initial: LiveState = {
  connected: false,
  messages: [],
  score: 0,
  level: null,
  category: null,
  signals: [],
  decisionRisk: null,
  attackForecast: null,
  escalated: false,
  escalationMessage: null,
  semanticPending: false,
  error: null,
};

export default function useLiveGuard(senderId: string = "live-mobile") {
  const socket = useRef<WebSocket | null>(null);
  const counter = useRef(0);
  const [state, setState] = useState(initial);

  const connect = useCallback(() => {
    socket.current?.close();
    const ws = new WebSocket(`${WS_BASE}/ws/live?sender_id=${encodeURIComponent(senderId)}`);
    socket.current = ws;
    ws.onopen = () => setState((s) => ({ ...s, connected: true, error: null }));
    ws.onerror = () =>
      setState((s) => ({ ...s, error: "Live Guard could not connect. Check the backend and retry." }));
    ws.onclose = () => setState((s) => ({ ...s, connected: false }));
    ws.onmessage = (event) => {
      try {
        const d = JSON.parse(event.data);
        if (d.type === "update") {
          setState((s) => ({
            ...s,
            score: d.score,
            level: d.level,
            category: d.category,
            signals: d.signals,
            decisionRisk: d.decision_risk,
            semanticPending: true,
          }));
        } else if (d.type === "semantic_update") {
          setState((s) => ({
            ...s,
            score: d.score,
            level: d.level,
            signals: d.signals,
            decisionRisk: d.decision_risk,
            attackForecast: d.attack_forecast,
            semanticPending: false,
          }));
        } else if (d.type === "escalation") {
          setState((s) => ({ ...s, escalated: true, escalationMessage: d.message }));
        }
      } catch {
        setState((s) => ({ ...s, error: "Live Guard returned an unreadable response." }));
      }
    };
  }, [senderId]);

  // Rebuild the WebSocket whenever the sender changes so the backend can
  // key its per-sender reputation cache correctly.
  useEffect(() => {
    counter.current = 0;
    setState(initial);
    connect();
    return () => socket.current?.close();
  }, [connect]);

  const sendMessage = useCallback((text: string) => {
    const value = text.trim();
    if (!value || socket.current?.readyState !== WebSocket.OPEN) return;
    counter.current += 1;
    setState((s) => ({ ...s, messages: [...s.messages, { id: counter.current, text: value }] }));
    socket.current.send(JSON.stringify({ text: value }));
  }, []);

  const reset = useCallback(() => {
    socket.current?.close();
    counter.current = 0;
    setState(initial);
    connect();
  }, [connect]);

  return { ...state, sendMessage, reset };
}
