import { Audio } from "expo-av";
import * as FileSystem from "expo-file-system";
import { useCallback, useEffect, useRef, useState } from "react";
import { Platform } from "react-native";
import { WS_BASE } from "../utils/api";

/**
 * Voice Guard streaming hook.
 * Backend contract: /api/ws/call-stream expects continuous raw 16 kHz mono
 * 16-bit little-endian PCM chunks over a binary WebSocket (see Vosk
 * KaldiRecognizer.AcceptWaveform in backend/app/main.py).
 *
 * Implementation:
 *   - iOS records LINEAR_PCM directly into a .wav container (44-byte header
 *     that we strip before sending, yielding raw PCM frames Vosk can consume).
 *   - Android: expo-av can't emit LINEAR_PCM natively, so we still stream but
 *     surface a friendly error if the segment isn't a WAV/RIFF container.
 *     Ship a native PCM recorder module (or a dev-client build) for Android
 *     production use.
 */
export type VoiceState = {
  connected: boolean;
  recording: boolean;
  score: number;
  level: string | null;
  transcript: string;
  evidence: string[];
  error: string | null;
  escalated: boolean;
};

const initial: VoiceState = {
  connected: false,
  recording: false,
  score: 0,
  level: null,
  transcript: "",
  evidence: [],
  error: null,
  escalated: false,
};

const SAMPLE_RATE = 16000;
const SEGMENT_MS = 1500;
const WAV_HEADER_BYTES = 44;

const recordingOptions: Audio.RecordingOptions = {
  isMeteringEnabled: false,
  android: {
    extension: ".wav",
    outputFormat: Audio.AndroidOutputFormat.DEFAULT,
    audioEncoder: Audio.AndroidAudioEncoder.DEFAULT,
    sampleRate: SAMPLE_RATE,
    numberOfChannels: 1,
    bitRate: 256000,
  },
  ios: {
    extension: ".wav",
    outputFormat: Audio.IOSOutputFormat.LINEARPCM,
    audioQuality: Audio.IOSAudioQuality.MAX,
    sampleRate: SAMPLE_RATE,
    numberOfChannels: 1,
    bitRate: 256000,
    linearPCMBitDepth: 16,
    linearPCMIsBigEndian: false,
    linearPCMIsFloat: false,
  },
  web: {
    mimeType: "audio/wav",
    bitsPerSecond: 256000,
  },
};

// Convert base64 -> Uint8Array without pulling in a dependency.
function base64ToBytes(b64: string): Uint8Array {
  const decode = (globalThis as any).atob as ((s: string) => string) | undefined;
  if (decode) {
    const bin = decode(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
    return out;
  }
  // Fallback: manual base64 decoder (RN sometimes lacks atob under Hermes web debug).
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  const lookup = new Uint8Array(128);
  for (let i = 0; i < chars.length; i += 1) lookup[chars.charCodeAt(i)] = i;
  const clean = b64.replace(/=+$/, "");
  const out = new Uint8Array(Math.floor((clean.length * 3) / 4));
  let p = 0;
  for (let i = 0; i < clean.length; i += 4) {
    const a = lookup[clean.charCodeAt(i)];
    const b = lookup[clean.charCodeAt(i + 1)];
    const c = lookup[clean.charCodeAt(i + 2)];
    const d = lookup[clean.charCodeAt(i + 3)];
    out[p++] = (a << 2) | (b >> 4);
    if (i + 2 < clean.length) out[p++] = ((b & 15) << 4) | (c >> 2);
    if (i + 3 < clean.length) out[p++] = ((c & 3) << 6) | d;
  }
  return out;
}

function isRiffWav(bytes: Uint8Array): boolean {
  if (bytes.length < 12) return false;
  return (
    bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
    bytes[8] === 0x57 && bytes[9] === 0x41 && bytes[10] === 0x56 && bytes[11] === 0x45
  );
}

function levelFor(score: number): string {
  if (score >= 75) return "High Risk";
  if (score >= 30) return "Suspicious";
  return "Safe";
}

export default function useVoiceGuard() {
  const [state, setState] = useState(initial);
  const ws = useRef<WebSocket | null>(null);
  const recording = useRef<Audio.Recording | null>(null);
  const stopped = useRef(true);

  const streamCurrentSegment = useCallback(async () => {
    const rec = recording.current;
    recording.current = null;
    if (!rec) return;
    try {
      await rec.stopAndUnloadAsync();
    } catch {
      return;
    }
    const uri = rec.getURI();
    if (!uri || ws.current?.readyState !== WebSocket.OPEN) return;
    try {
      const b64 = await FileSystem.readAsStringAsync(uri, { encoding: FileSystem.EncodingType.Base64 });
      const bytes = base64ToBytes(b64);
      if (!isRiffWav(bytes)) {
        // Android's MediaRecorder emitted a compressed container (m4a/3gp) —
        // Vosk cannot consume this. Surface an actionable error once, then bail.
        setState((s) =>
          s.error
            ? s
            : { ...s, error: "This device cannot capture raw PCM in Expo Go. Build a dev client or run on iOS to use Voice Guard." },
        );
        return;
      }
      const pcm = bytes.subarray(WAV_HEADER_BYTES);
      if (pcm.byteLength === 0) return;
      // Copy into a fresh ArrayBuffer so WebSocket.send doesn't ship the surrounding buffer.
      const payload = new Uint8Array(pcm.byteLength);
      payload.set(pcm);
      ws.current.send(payload.buffer);
    } catch {
      /* segment lost — next tick will send the following one */
    } finally {
      try {
        await FileSystem.deleteAsync(uri, { idempotent: true });
      } catch {
        /* best effort */
      }
    }
  }, []);

  const startSegment = useCallback(async () => {
    const next = new Audio.Recording();
    await next.prepareToRecordAsync(recordingOptions);
    await next.startAsync();
    recording.current = next;
  }, []);

  const runLoop = useCallback(async () => {
    while (!stopped.current && ws.current?.readyState === WebSocket.OPEN) {
      try {
        await startSegment();
      } catch (e) {
        setState((s) => ({ ...s, error: e instanceof Error ? e.message : "Microphone failed to start." }));
        return;
      }
      await new Promise((r) => setTimeout(r, SEGMENT_MS));
      if (stopped.current) break;
      await streamCurrentSegment();
    }
  }, [startSegment, streamCurrentSegment]);

  const start = useCallback(async () => {
    try {
      const permission = await Audio.requestPermissionsAsync();
      if (!permission.granted) throw new Error("Microphone permission was denied.");
      await Audio.setAudioModeAsync({
        allowsRecordingIOS: true,
        playsInSilentModeIOS: true,
        staysActiveInBackground: false,
        shouldDuckAndroid: true,
      });
      const socket = new WebSocket(`${WS_BASE}/api/ws/call-stream`);
      ws.current = socket;
      socket.binaryType = "arraybuffer";
      socket.onopen = () => {
        setState((s) => ({ ...s, connected: true, recording: true, error: null }));
        stopped.current = false;
        runLoop();
      };
      socket.onmessage = (event) => {
        try {
          const d = JSON.parse(event.data as string);
          if (d.error) {
            setState((s) => ({ ...s, error: d.error }));
            return;
          }
          setState((s) => {
            const score = typeof d.score === "number" ? d.score : s.score;
            const nextTranscript = d.transcript
              ? d.is_final
                ? `${s.transcript ? s.transcript + " " : ""}${d.transcript}`
                : d.transcript
              : s.transcript;
            return {
              ...s,
              score,
              level: levelFor(score),
              transcript: nextTranscript,
              evidence: Array.isArray(d.evidence) ? d.evidence : s.evidence,
              escalated: s.escalated || d.action === "freeze",
            };
          });
        } catch {
          /* ignore malformed frame */
        }
      };
      socket.onerror = () =>
        setState((s) => ({ ...s, error: "Voice Guard could not connect. Check the backend and retry." }));
      socket.onclose = () => setState((s) => ({ ...s, connected: false, recording: false }));
    } catch (e) {
      setState((s) => ({ ...s, error: e instanceof Error ? e.message : "Microphone could not start." }));
    }
  }, [runLoop]);

  const stop = useCallback(async () => {
    stopped.current = true;
    const rec = recording.current;
    recording.current = null;
    if (rec) {
      try {
        await rec.stopAndUnloadAsync();
      } catch {
        /* ignore */
      }
    }
    ws.current?.close();
    ws.current = null;
    setState((s) => ({ ...s, connected: false, recording: false }));
  }, []);

  const reset = useCallback(async () => {
    await stop();
    setState(initial);
  }, [stop]);

  useEffect(
    () => () => {
      stopped.current = true;
      recording.current?.stopAndUnloadAsync().catch(() => undefined);
      recording.current = null;
      ws.current?.close();
      ws.current = null;
    },
    [],
  );

  // Platform hint surfaced for the screen to render if useful.
  const platformNote =
    Platform.OS === "android"
      ? "Android in Expo Go can't emit raw PCM — use iOS or a dev client build for full accuracy."
      : null;

  return { ...state, start, stop, reset, platformNote };
}
