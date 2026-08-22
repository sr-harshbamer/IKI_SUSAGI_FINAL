import { Audio } from "expo-av";
import * as FileSystem from "expo-file-system";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, AppStateStatus, Platform } from "react-native";
import { useSettings } from "../context/SettingsContext";
import { startBackgroundListening, stopBackgroundListening } from "../utils/backgroundService";
import { WS_BASE } from "../utils/api";

/**
 * Voice Guard streaming hook.
 *
 * Backend contract: /api/ws/call-stream expects continuous raw 16 kHz mono
 * 16-bit little-endian PCM chunks over a binary WebSocket (Vosk
 * KaldiRecognizer.AcceptWaveform).
 *
 * Two implementations, chosen at runtime:
 *   - Android (dev client): `react-native-live-audio-stream` yields native
 *     PCM chunks as base64 -> streamed with no header. Works in any dev
 *     client build; **not available in Expo Go** (native module).
 *   - iOS / fallback: `expo-av` records LINEAR_PCM WAV segments, we read the
 *     file, strip the 44-byte RIFF/WAVE header, and stream the raw PCM.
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

// Base64 -> Uint8Array. Uses atob when present, falls back to a manual
// decoder so this works under any Hermes/JSC environment.
function base64ToBytes(b64: string): Uint8Array {
  const decode = (globalThis as any).atob as ((s: string) => string) | undefined;
  if (decode) {
    const bin = decode(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
    return out;
  }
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

// Lazy-load the native PCM streamer so Expo Go on Android doesn't crash at
// import time — the module simply isn't there in Expo Go. If require fails
// we fall back to the expo-av chunked path.
type LiveAudioStreamModule = {
  init: (opts: { sampleRate: number; channels: number; bitsPerSample: number; audioSource: number; bufferSize: number }) => void;
  start: () => void;
  stop: () => Promise<string> | void;
  on: (event: "data", listener: (b64: string) => void) => void;
};
function loadLiveAudioStream(): LiveAudioStreamModule | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const mod = require("react-native-live-audio-stream");
    return (mod && (mod.default || mod)) as LiveAudioStreamModule;
  } catch {
    return null;
  }
}

export default function useVoiceGuard() {
  const [state, setState] = useState(initial);
  const { voiceAutoStopSeconds, backgroundListening } = useSettings();
  const [autoStopAt, setAutoStopAt] = useState<number | null>(null);
  const [backgroundActive, setBackgroundActive] = useState(false);
  const ws = useRef<WebSocket | null>(null);
  const recording = useRef<Audio.Recording | null>(null);
  const stopped = useRef(true);
  const nativeStreamer = useRef<LiveAudioStreamModule | null>(null);
  const usingNative = useRef(false);
  const autoStopMs = voiceAutoStopSeconds * 1000;
  const autoStopMsRef = useRef(autoStopMs);
  autoStopMsRef.current = autoStopMs;
  const backgroundListeningRef = useRef(backgroundListening);
  backgroundListeningRef.current = backgroundListening;
  const idleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearIdleTimer = useCallback(() => {
    if (idleTimer.current) {
      clearTimeout(idleTimer.current);
      idleTimer.current = null;
    }
    setAutoStopAt(null);
  }, []);

  const armIdleTimer = useCallback(() => {
    if (autoStopMsRef.current <= 0) return; // feature disabled
    if (idleTimer.current) clearTimeout(idleTimer.current);
    const fireAt = Date.now() + autoStopMsRef.current;
    setAutoStopAt(fireAt);
    idleTimer.current = setTimeout(() => {
      idleTimer.current = null;
      setAutoStopAt(null);
      // Late require avoids TDZ: stop is declared below via useCallback.
      stopFnRef.current?.();
    }, autoStopMsRef.current);
  }, []);

  // Late-bound stop reference so armIdleTimer can call it without a
  // dependency cycle.
  const stopFnRef = useRef<null | (() => void)>(null);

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
        setState((s) =>
          s.error
            ? s
            : { ...s, error: "This device cannot capture raw PCM in Expo Go. Build a dev client (Android) or run on iOS." },
        );
        return;
      }
      const pcm = bytes.subarray(WAV_HEADER_BYTES);
      if (pcm.byteLength === 0) return;
      const payload = new Uint8Array(pcm.byteLength);
      payload.set(pcm);
      ws.current.send(payload.buffer);
    } catch {
      /* segment lost — next tick sends the following one */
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

  const runExpoAvLoop = useCallback(async () => {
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

  const startNativeStream = useCallback((streamer: LiveAudioStreamModule) => {
    // 6 = MediaRecorder.AudioSource.VOICE_RECOGNITION on Android; robust
    // against noise cancellation systems that would otherwise chop Vosk's
    // input. Buffer size ~ 2048 gives ~64 ms latency at 16 kHz mono 16-bit.
    streamer.init({ sampleRate: SAMPLE_RATE, channels: 1, bitsPerSample: 16, audioSource: 6, bufferSize: 2048 });
    streamer.on("data", (b64) => {
      if (ws.current?.readyState !== WebSocket.OPEN) return;
      const bytes = base64ToBytes(b64);
      if (bytes.byteLength === 0) return;
      const payload = new Uint8Array(bytes.byteLength);
      payload.set(bytes);
      ws.current.send(payload.buffer);
    });
    streamer.start();
  }, []);

  const start = useCallback(async () => {
    try {
      const permission = await Audio.requestPermissionsAsync();
      if (!permission.granted) throw new Error("Microphone permission was denied.");
      await Audio.setAudioModeAsync({
        allowsRecordingIOS: true,
        playsInSilentModeIOS: true,
        staysActiveInBackground: backgroundListeningRef.current,
        shouldDuckAndroid: true,
      });

      // Prefer the native PCM streamer on Android when a dev client is
      // available; otherwise fall back to the expo-av file-chunk path.
      let streamer: LiveAudioStreamModule | null = null;
      if (Platform.OS === "android") {
        streamer = loadLiveAudioStream();
      }

      const socket = new WebSocket(`${WS_BASE}/api/ws/call-stream`);
      ws.current = socket;
      socket.binaryType = "arraybuffer";
      socket.onopen = () => {
        setState((s) => ({ ...s, connected: true, recording: true, error: null }));
        stopped.current = false;
        // Kick off the auto-stop timer the moment recording starts so the
        // "burn no battery after a call ends" guarantee holds even when the
        // caller never speaks a word.
        armIdleTimer();
        if (streamer) {
          nativeStreamer.current = streamer;
          usingNative.current = true;
          try {
            startNativeStream(streamer);
          } catch (e) {
            setState((s) => ({ ...s, error: e instanceof Error ? e.message : "Native audio streamer failed." }));
          }
        } else {
          usingNative.current = false;
          runExpoAvLoop();
        }
      };
      socket.onmessage = (event) => {
        try {
          const d = JSON.parse(event.data as string);
          if (d.error) {
            setState((s) => ({ ...s, error: d.error }));
            return;
          }
          // Backend only sends `transcript` when Vosk sees actual words
          // (partial or final) — so any non-empty transcript proves the
          // caller is still speaking. Reset the idle countdown here.
          if (typeof d.transcript === "string" && d.transcript.trim().length > 0) {
            armIdleTimer();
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
  }, [runExpoAvLoop, startNativeStream, armIdleTimer]);

  const stop = useCallback(async () => {
    stopped.current = true;
    clearIdleTimer();
    // Best-effort: undo the sticky notification / keep-awake if we set it.
    stopBackgroundListening().catch(() => undefined);
    setBackgroundActive(false);
    if (usingNative.current && nativeStreamer.current) {
      try {
        await Promise.resolve(nativeStreamer.current.stop());
      } catch {
        /* ignore */
      }
      usingNative.current = false;
    }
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
  }, [clearIdleTimer]);
  // Keep the ref current so armIdleTimer's setTimeout callback can invoke
  // the latest stop implementation without capturing a stale closure.
  stopFnRef.current = stop;

  const reset = useCallback(async () => {
    await stop();
    setState(initial);
  }, [stop]);

  useEffect(
    () => () => {
      stopped.current = true;
      clearIdleTimer();
      if (usingNative.current && nativeStreamer.current) {
        try {
          nativeStreamer.current.stop();
        } catch {
          /* ignore */
        }
      }
      recording.current?.stopAndUnloadAsync().catch(() => undefined);
      recording.current = null;
      ws.current?.close();
      ws.current = null;
    },
    [clearIdleTimer],
  );

  // If the user changes the auto-stop preference mid-recording, re-arm
  // (or disarm) so the countdown reflects the new setting immediately.
  useEffect(() => {
    if (!state.recording) return;
    if (autoStopMs <= 0) clearIdleTimer();
    else armIdleTimer();
  }, [autoStopMs, state.recording, armIdleTimer, clearIdleTimer]);

  // AppState-driven background bridge: when Voice Guard is recording and
  // the user backgrounds the app AND the background-listening toggle is on,
  // start the OS-side foreground affordances (persistent notification +
  // keep-awake). Undo on foreground or when recording stops.
  useEffect(() => {
    const sub = AppState.addEventListener("change", (next: AppStateStatus) => {
      if (next === "background" && state.recording && backgroundListeningRef.current) {
        startBackgroundListening()
          .then(() => setBackgroundActive(true))
          .catch(() => undefined);
      } else if (next === "active" && backgroundActive) {
        stopBackgroundListening()
          .catch(() => undefined)
          .finally(() => setBackgroundActive(false));
      }
    });
    return () => sub.remove();
  }, [state.recording, backgroundActive]);

  // If the toggle flips off mid-recording, immediately tear the background
  // stack down so the user's preference wins.
  useEffect(() => {
    if (!backgroundListening && backgroundActive) {
      stopBackgroundListening()
        .catch(() => undefined)
        .finally(() => setBackgroundActive(false));
    }
  }, [backgroundListening, backgroundActive]);

  // If recording ends while the app is still backgrounded, clear the
  // sticky notification so the user isn't left with a dangling indicator.
  useEffect(() => {
    if (!state.recording && backgroundActive) {
      stopBackgroundListening()
        .catch(() => undefined)
        .finally(() => setBackgroundActive(false));
    }
  }, [state.recording, backgroundActive]);

  const platformNote =
    Platform.OS === "android" && !loadLiveAudioStream()
      ? "Android in Expo Go can't emit raw PCM. Build a dev client with the native PCM streamer for full accuracy."
      : null;

  return {
    ...state,
    start,
    stop,
    reset,
    platformNote,
    autoStopAt,
    autoStopSeconds: voiceAutoStopSeconds,
    backgroundActive,
    backgroundEnabled: backgroundListening,
  };
}
