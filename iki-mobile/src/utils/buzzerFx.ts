import { Audio } from "expo-av";
import * as Haptics from "expo-haptics";

/**
 * Fire the full "high risk" buzzer effect: haptics + short sound.
 * Reused by BuzzerAlert (real alerts) and the Silent Test Alert modal
 * (Settings preview) so they can never drift out of sync.
 *
 * Returns a cleanup that unloads the sound. Safe to call repeatedly.
 */
export async function fireBuzzerFx(): Promise<() => Promise<void>> {
  let sound: Audio.Sound | null = null;
  try {
    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    setTimeout(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => undefined), 220);
  } catch {
    /* haptics unsupported — sound still plays */
  }
  try {
    const loaded = await Audio.Sound.createAsync(require("../../assets/buzzer.mp3"));
    sound = loaded.sound;
    await sound.playAsync();
  } catch {
    /* asset load failed — return a no-op cleanup */
  }
  return async () => {
    try {
      await sound?.unloadAsync();
    } catch {
      /* best effort */
    }
  };
}
