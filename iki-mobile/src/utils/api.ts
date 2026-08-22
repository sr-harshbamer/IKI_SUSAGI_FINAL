import axios from "axios";

export const API_BASE = process.env.EXPO_PUBLIC_API_URL as string;
export const WS_BASE = API_BASE.replace(/^http/, "ws");
export const api = axios.create({ baseURL: API_BASE, timeout: 60000 });
export const fetchInsights = () => api.get("/api/insights").then((r) => r.data);
export const fetchHistory = (limit = 12) => api.get(`/api/history?limit=${limit}`).then((r) => r.data);
export const fetchEscalations = (limit = 10) => api.get(`/api/escalations?limit=${limit}`).then((r) => r.data);