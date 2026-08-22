import * as KeepAwake from "expo-keep-awake";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";

/**
 * Background-listening plumbing.
 *
 *   • iOS uses the app.json `UIBackgroundModes: ["audio"]` entitlement +
 *     `Audio.setAudioModeAsync({ staysActiveInBackground: true })` (set at
 *     mic start-up in useVoiceGuard). That's enough for the mic to stay
 *     live when backgrounded — no notification required.
 *   • Android needs an ongoing notification to signal "foreground work" so
 *     the OS doesn't kill our JS runtime the moment the user swipes home.
 *     We combine that with `expo-keep-awake` to hold the CPU on.
 *
 * In Expo Go, notification categories aren't fully sticky and the OS may
 * still tear us down aggressively — recommend a dev client build.
 */

const KEEP_AWAKE_TAG = "iki-voice-guard";
const CHANNEL_ID = "iki-voice-guard";
const NOTIFICATION_ID = "iki-voice-guard-listening";

let notificationHandlerConfigured = false;
let channelEnsured = false;
let currentNotificationId: string | null = null;

async function ensureNotificationChannel() {
  if (channelEnsured || Platform.OS !== "android") return;
  try {
    await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
      name: "Voice Guard",
      importance: Notifications.AndroidImportance.LOW,
      sound: null,
      vibrationPattern: [0],
      lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
      showBadge: false,
    });
    channelEnsured = true;
  } catch {
    /* channel setup is best effort */
  }
}

function configureHandler() {
  if (notificationHandlerConfigured) return;
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowAlert: true,
      shouldPlaySound: false,
      shouldSetBadge: false,
    }),
  });
  notificationHandlerConfigured = true;
}

export async function startBackgroundListening(): Promise<void> {
  configureHandler();
  try {
    KeepAwake.activateKeepAwakeAsync(KEEP_AWAKE_TAG).catch(() => undefined);
  } catch {
    /* keep-awake unsupported — mic still keeps running for a while */
  }

  await ensureNotificationChannel();
  const perms = await Notifications.getPermissionsAsync();
  if (!perms.granted && perms.canAskAgain) {
    // No prompt-blocking — just try. If the user denies, the mic itself
    // still keeps working; they simply won't see the sticky indicator.
    await Notifications.requestPermissionsAsync().catch(() => undefined);
  }
  try {
    currentNotificationId = await Notifications.scheduleNotificationAsync({
      identifier: NOTIFICATION_ID,
      content: {
        title: "Iki Voice Guard is listening",
        body: "Tap to return to the app. This notification keeps the mic active while Iki is in the background.",
        sticky: true,
        priority: Notifications.AndroidNotificationPriority.LOW,
        color: "#0D9488",
        data: { origin: "voice-guard" },
      },
      trigger: null,
    });
  } catch {
    /* notification failed — fall back to keep-awake only */
  }
}

export async function stopBackgroundListening(): Promise<void> {
  try {
    KeepAwake.deactivateKeepAwake(KEEP_AWAKE_TAG);
  } catch {
    /* ignore */
  }
  try {
    if (currentNotificationId) {
      await Notifications.dismissNotificationAsync(currentNotificationId);
    } else {
      await Notifications.dismissNotificationAsync(NOTIFICATION_ID);
    }
  } catch {
    /* ignore */
  }
  currentNotificationId = null;
}
