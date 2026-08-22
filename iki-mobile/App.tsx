import React from "react";
import ShareIntentGate from "./src/components/ShareIntentGate";
import { DigestProvider } from "./src/context/DigestContext";
import { SettingsProvider } from "./src/context/SettingsContext";
import { SharedTextProvider } from "./src/context/SharedTextContext";
import { WatchlistProvider } from "./src/context/WatchlistContext";
import AppNavigator from "./src/navigation/AppNavigator";

export default function App() {
  return (
    <SettingsProvider>
      <WatchlistProvider>
        <DigestProvider>
          <SharedTextProvider>
            <ShareIntentGate>
              <AppNavigator />
            </ShareIntentGate>
          </SharedTextProvider>
        </DigestProvider>
      </WatchlistProvider>
    </SettingsProvider>
  );
}
