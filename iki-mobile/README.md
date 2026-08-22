# iki-mobile

A native Expo React-Native client that mirrors the Iki website (Live Guard,
Voice Guard, Insights, About) with a **buzzer alert** whenever the scam score
crosses the configurable threshold.

## Susagi theme

- White canvas, dark-gray primary text (`#111827`), teal accent (`#0D9488`)
- Bottom-tab navigation: Live · Voice · Insights · About · Settings
- Red freeze overlay + `⚠️ High-risk scam detected!` banner + short buzzer at
  or above the threshold (fires once per crossing)

## Feature map

### Live Guard
Mirrors the website: WebSocket to `${WS_BASE}/ws/live`, streamed messages,
risk verdict panel, freeze overlay, escalation banner.

### Voice Guard — raw PCM streaming
Backend WebSocket `/api/ws/call-stream` uses Vosk `KaldiRecognizer` and
expects continuous raw **16 kHz mono 16-bit little-endian PCM**.

`src/hooks/useVoiceGuard.ts` picks the right implementation at runtime:

- **Android (dev client)** — `react-native-live-audio-stream` yields native
  PCM chunks as base64; they're decoded and shipped straight to the socket.
- **iOS / fallback** — `expo-av` records LINEAR_PCM WAV segments, we read the
  file via `expo-file-system`, strip the 44-byte header, and send raw PCM.

> Android + **Expo Go** cannot load native modules, so it falls back to the
> expo-av path — Android's MediaRecorder emits MPEG-4 by default which Vosk
> can't decode. The hook detects this and surfaces a friendly banner asking
> the user to run a dev client build (see below).

### Buzzer alert + haptics
`src/components/BuzzerAlert.tsx` watches the current score and the
configured threshold. On upward crossings it:

1. Fires `Haptics.notificationAsync(Error)` followed by a heavy impact
   pulse — silent phones still buzz.
2. Plays `assets/buzzer.mp3` once via `expo-av`.
3. Renders the `⚠️ High-risk scam detected!` banner.
4. The parent screen keeps the red `FreezeOverlay` shown.

A `useRef` guard prevents repeat plays while the score stays above the limit.

### Configurable threshold
`src/context/SettingsContext.tsx` stores `threatLimit` (30–95) in
`AsyncStorage`; the Settings tab lets users nudge by ±5, jump to presets
(50/60/70/80/90), or reset to the default of 70. All threshold-aware
components (`BuzzerAlert`, `RiskVerdictPanel`, `LiveGuardScreen`,
`VoiceGuardScreen`) subscribe via `useSettings()`.

### Share to Iki
`src/components/ShareIntentGate.tsx` bridges the OS share sheet into
Live Guard:

- **URL scheme** (works in Expo Go too) —
  `iki://live?text=<url-encoded-message>`. `expo-linking` catches both
  cold-start and warm URLs.
- **System share sheet** (dev client / production build) — `expo-share-intent`
  plugin registers a `text/plain` `SEND` intent filter on Android and a
  Share Extension on iOS. Any shared text is pushed into a
  `SharedTextContext` buffer; Live Guard's composer prefills on mount.

## Run locally

```
# 1. Start the Iki backend (from the original repo)
cd iki/backend
python -m venv .venv && source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements.txt
python download_vosk.py                              # one-time Vosk model
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000

# 2. Point the mobile app at the backend host (LAN IP, not 127.0.0.1, so a
#    physical device on Expo Go can reach it).
#    Edit /app/iki-mobile/.env:
#    EXPO_PUBLIC_API_URL=http://192.168.1.42:8000

# 3. Run the app
cd iki-mobile
yarn install
npx expo start            # scan the QR code from Expo Go (limited: no PCM on Android,
                          # no share-sheet — deep links work)
```

Test flow:

- **Live Guard** — type suspicious messages; watch score, risk bar, freeze
  overlay, and buzzer trigger at score ≥ your configured threshold.
- **Voice Guard** — grant mic permission; speak; iOS streams raw PCM
  natively, Android requires a dev client.
- **Settings** — nudge the threshold; go back to Live/Voice and confirm the
  banner/buzzer trigger points shifted.
- **Share to Iki** — from any other app, share a piece of text into Iki;
  Live Guard's composer prefills with it. Or open a deep link like
  `iki://live?text=Congrats%20you%20won`.

## Dev-client build (Android PCM + share sheet)

`react-native-live-audio-stream` and `expo-share-intent` both need native
code, so they only work in a dev client — not in Expo Go.

```
npm install -g eas-cli
eas login
eas build --profile development --platform android   # or ios
# Install the resulting APK/IPA, then:
npx expo start --dev-client
```

`eas.json` ships with a `development` profile pre-wired for internal
distribution and a `EXPO_PUBLIC_API_URL` placeholder — swap that in your
own EAS config or override at build time (`--env`).

## Production build

```
eas build --profile production --platform all
```
