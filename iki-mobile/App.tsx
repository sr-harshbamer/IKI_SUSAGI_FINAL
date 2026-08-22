import React from "react";
import CallDetectionBridge from "./src/components/CallDetectionBridge";
import ShareIntentGate from "./src/components/ShareIntentGate";
import { AutoStartProvider } from "./src/context/AutoStartContext";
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
            <AutoStartProvider>
              <ShareIntentGate>
                <CallDetectionBridge />
                <AppNavigator />
              </ShareIntentGate>
            </AutoStartProvider>
          </SharedTextProvider>
        </DigestProvider>
      </WatchlistProvider>
    </SettingsProvider>
  );
}
