import * as Linking from "expo-linking";
import React, { useEffect } from "react";
import { useSharedText } from "../context/SharedTextContext";

/**
 * Bridge between the OS share sheet / deep links and Iki's Live Guard.
 *
 *   • expo-share-intent — plain-text share receiver on a dev-client build.
 *     Guarded by a lazy require so Expo Go (no native module) doesn't crash.
 *   • expo-linking     — supplements with URL scheme: iki://live?text=...
 */

type ShareIntentModule = {
  useShareIntent: () => {
    shareIntent?: { text?: string; webUrl?: string } | null;
    hasShareIntent?: boolean;
    resetShareIntent?: () => void;
  };
};

function loadShareIntent(): ShareIntentModule | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const mod = require("expo-share-intent");
    return mod as ShareIntentModule;
  } catch {
    return null;
  }
}

const shareIntent = loadShareIntent();

function DevClientBridge({ push }: { push: (text: string) => void }) {
  const hook = shareIntent!.useShareIntent();
  useEffect(() => {
    const text = hook.shareIntent?.text || hook.shareIntent?.webUrl;
    if (text) {
      push(text);
      hook.resetShareIntent?.();
    }
  }, [hook, push]);
  return null;
}

export default function ShareIntentGate({ children }: React.PropsWithChildren) {
  const { push } = useSharedText();

  // URL-scheme path (works in Expo Go too): iki://live?text=<encoded>
  useEffect(() => {
    const parseAndPush = (url: string | null) => {
      if (!url) return;
      try {
        const parsed = Linking.parse(url);
        const raw = (parsed.queryParams?.text as string | undefined) || (parsed.queryParams?.q as string | undefined);
        if (raw) push(decodeURIComponent(raw));
      } catch {
        /* ignore malformed url */
      }
    };
    Linking.getInitialURL().then(parseAndPush).catch(() => undefined);
    const sub = Linking.addEventListener("url", ({ url }) => parseAndPush(url));
    return () => sub.remove();
  }, [push]);

  return (
    <>
      {shareIntent && <DevClientBridge push={push} />}
      {children}
    </>
  );
}
