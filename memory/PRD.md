# Iki Mobile — PRD

## Original problem statement
Turn the existing Iki repo (Next.js site + FastAPI backend) into a fully
functional Expo React-Native app that reproduces the current website
features (Live Guard, Voice Guard, Insights, About, risk bar, freeze
overlay, error handling). Add one new feature: a **BuzzerAlert** that plays
a short buzzer sound and shows a warning banner when the scam score
reaches the threat limit.

## Architecture

```
/app
├── backend/                 # existing FastAPI (Iki) — CORS enabled for mobile
│   └── app/main.py          # ws /ws/live and /api/ws/call-stream
├── frontend/                # existing Next.js site (unchanged)
└── iki-mobile/              # Expo React-Native TypeScript app
    ├── App.tsx              # wraps Settings + SharedText providers +
    │                        # ShareIntentGate around AppNavigator
    ├── app.json             # RECORD_AUDIO + VIBRATE + NSMicrophoneUsage +
    │                        # iki:// scheme + text/plain SEND intent +
    │                        # expo-share-intent plugin
    ├── eas.json             # dev-client / preview / production build
    │                        # profiles for EAS
    ├── package.json         # expo, expo-av, expo-file-system, expo-haptics,
    │                        # expo-linking, expo-share-intent,
    │                        # react-native-live-audio-stream, react-navigation
    ├── assets/              # susagi-logo.png, susagi-icon.png, buzzer.mp3
    └── src/
        ├── components/      # BuzzerAlert, ErrorBanner, RiskVerdictPanel,
        │                    # MessageList, FreezeOverlay, ShareIntentGate
        ├── context/         # SettingsContext (threat limit), SharedTextContext
        ├── hooks/           # useLiveGuard, useVoiceGuard (Android native
        │                    # PCM + iOS expo-av fallback)
        ├── navigation/      # AppNavigator (5-tab bottom bar + deep links)
        ├── screens/         # LiveGuard, VoiceGuard, Insights, About,
        │                    # Settings
        └── utils/           # api, theme
```

## User personas
- Everyday user unsure whether an SMS / DM / voice call is a scam.
- Wants to tune how aggressive the alarm is.
- Wants to share suspicious text into Iki from any other app.

## Core requirements (static)
- Susagi minimal theme (white bg, dark-gray text, teal accent).
- Bottom-tab navigation: Live · Voice · Insights · About · Settings.
- Real-time WebSockets to backend for both guards.
- Buzzer + warning banner + freeze overlay when score ≥ configured
  threshold (fires **once** per crossing, guarded by `useRef`).
- Haptics fire alongside the buzzer for silent phones.
- User-tunable threshold persisted in AsyncStorage (range 30–95).
- OS share sheet + `iki://` deep links route into Live Guard with the
  incoming text prefilled in the composer.

## What's been implemented
- **2026-01** — Expo project scaffold (`iki-mobile`), Susagi theme,
  navigation, all screens, hooks, components, buzzer asset, CORS
  middleware on FastAPI.
- **2026-01** — Voice Guard rewritten to use `expo-av` LINEAR_PCM WAV
  recording + `expo-file-system` base64 read + 44-byte header strip so
  raw 16 kHz mono PCM is streamed over `/api/ws/call-stream`.
- **2026-01** — Buzzer haptics: `expo-haptics` fires an Error
  notification + heavy impact pulse alongside the buzzer sound.
- **2026-01** — Android native PCM path: `react-native-live-audio-stream`
  is lazy-required in `useVoiceGuard`; when a dev client is present the
  hook uses it, otherwise it falls back to expo-av. `eas.json` ships with
  a `development` profile for dev-client builds.
- **2026-01** — Configurable threshold: `SettingsContext` persists
  `threatLimit` (30–95) in AsyncStorage. New Settings tab exposes ±5
  steppers, preset chips (50/60/70/80/90), and a reset-to-default action.
  `BuzzerAlert`, `RiskVerdictPanel`, `LiveGuardScreen`, and
  `VoiceGuardScreen` all read `threatLimit` from context.
- **2026-01** — Share to Iki: `iki://` scheme + `text/plain` SEND intent
  filter in `app.json`, `expo-share-intent` plugin registered.
  `ShareIntentGate` (`src/components/ShareIntentGate.tsx`) lazily requires
  `expo-share-intent` (so Expo Go doesn't crash) and layers `expo-linking`
  URL parsing on top. Any incoming text lands in `SharedTextContext` and
  Live Guard's composer prefills on mount.

## Prioritized backlog

### P0 — done
- [x] Buzzer + warning banner + freeze overlay at score ≥ threshold
- [x] Live Guard WS parity with website
- [x] Voice Guard streams raw PCM (iOS + Android dev client)
- [x] Configurable threshold with persistent storage
- [x] Haptics alongside buzzer
- [x] OS share sheet + deep link into Live Guard

### P1
- [ ] Pin `numpy` in `/app/backend/requirements.txt` to `>=1.26,<2.0`.
- [ ] Automated Detox / Maestro flow that flips the threshold, injects a
  synthetic high-score message, and asserts the banner + freeze overlay
  render together.
- [ ] Native iOS Share Extension polish (icon, group identifier).

### P2
- [ ] Offline history cache via `AsyncStorage` on Insights.
- [ ] Multi-preset threshold profiles (Family / Solo / Aggressive).
- [ ] Localised copy for high-priority markets.

## Next tasks
1. User configures `EXPO_PUBLIC_API_URL` to their LAN backend host.
2. iOS or Expo Go smoke test: Live Guard buzzer + banner + freeze at
   score ≥ configured threshold; deep link `iki://live?text=...` prefills.
3. Android dev client build via `eas build --profile development
   --platform android` to unlock native PCM streaming and the system
   share sheet.

## Testing status
- TypeScript project compiles clean (`tsc --noEmit`).
- Live end-to-end runtime testing deferred — mobile needs to run on the
  user's own device/Simulator against their LAN backend.
