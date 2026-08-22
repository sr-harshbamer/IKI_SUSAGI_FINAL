import React from "react";
import ShareIntentGate from "./src/components/ShareIntentGate";
import { SettingsProvider } from "./src/context/SettingsContext";
import { SharedTextProvider } from "./src/context/SharedTextContext";
import AppNavigator from "./src/navigation/AppNavigator";

export default function App() {
  return (
    <SettingsProvider>
      <SharedTextProvider>
        <ShareIntentGate>
          <AppNavigator />
        </ShareIntentGate>
      </SharedTextProvider>
    </SettingsProvider>
  );
}
