import { useEffect, useRef } from "react";
import { useAutoStart } from "../context/AutoStartContext";
import { useSettings } from "../context/SettingsContext";
import { jumpToVoiceGuard } from "../navigation/navigationRef";

/**
 * Watches the OS's phone-call state (via react-native-call-detection) and
 * asks Voice Guard to start itself when a call is incoming or picked up.
 *
 * The module is lazy-required so Expo Go doesn't crash on import — it just
 * silently no-ops there (dev-client / production build required for real
 * call detection).
 */

type CallState = "Connected" | "Disconnected" | "Incoming" | "Dialing" | "Offhook" | "Missed";

// Any of these states = "user is actively on a call" -> start listening.
const ACTIVE_CALL_STATES = new Set<CallState>(["Incoming", "Offhook", "Connected", "Dialing"]);
const CALL_ENDED_STATES = new Set<CallState>(["Disconnected", "Missed"]);

type CallDetectorCtor = new (
  callback: (state: CallState, phoneNumber?: string) => void,
  readPhoneNumberAndroid?: boolean,
  permissionDeniedCallback?: (reason: unknown) => void,
  permissionMessage?: { title: string; message: string },
) => { dispose: () => void };

function loadCallDetector(): CallDetectorCtor | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const mod = require("react-native-call-detection");
    return (mod && (mod.default || mod)) as CallDetectorCtor;
  } catch {
    return null;
  }
}

export default function CallDetectionBridge() {
  const { autoStartOnCall } = useSettings();
  const { signal, cancel, clearCallerNumber } = useAutoStart();
  const detectorRef = useRef<{ dispose: () => void } | null>(null);

  useEffect(() => {
    if (!autoStartOnCall) {
      detectorRef.current?.dispose();
      detectorRef.current = null;
      return;
    }
    const Ctor = loadCallDetector();
    if (!Ctor) {
      // Module missing (e.g. Expo Go). No-op — Settings hint explains why.
      return;
    }
    try {
      detectorRef.current = new Ctor(
        (event: CallState, phoneNumber?: string) => {
          if (ACTIVE_CALL_STATES.has(event)) {
            signal(phoneNumber);
            jumpToVoiceGuard();
          } else if (CALL_ENDED_STATES.has(event)) {
            // Drop the caller preview + pending flag when the call ends
            // so a stale number never lingers on the Voice tab.
            cancel();
            clearCallerNumber();
          }
        },
        true, // readPhoneNumberAndroid — surfaces caller number on Android
        () => undefined,
        {
          title: "Iki needs to detect calls",
          message: "Iki uses phone state to start Voice Guard automatically and show the incoming number.",
        },
      );
    } catch {
      /* native init failed — feature stays inert */
    }
    return () => {
      detectorRef.current?.dispose();
      detectorRef.current = null;
    };
  }, [autoStartOnCall, signal, cancel, clearCallerNumber]);

  return null;
}
