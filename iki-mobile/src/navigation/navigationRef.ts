import { createNavigationContainerRef } from "@react-navigation/native";

// Shared ref so imperative flows (e.g. call-detection auto-start) can
// navigate without prop-drilling through every screen.
export const navigationRef = createNavigationContainerRef<any>();

/** Jumps into the Voice Guard tab from anywhere in the app. */
export function jumpToVoiceGuard(): boolean {
  if (!navigationRef.isReady()) return false;
  try {
    // AppNavigator nests a bottom-tab under a stack named "Iki".
    navigationRef.navigate("Iki", { screen: "Voice" });
    return true;
  } catch {
    return false;
  }
}
