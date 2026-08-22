# Iki Mobile — PRD

## Original problem statement
Turn the existing Iki repo (Next.js site + FastAPI backend) into a fully
functional Expo React-Native app that reproduces the current website
features (Live Guard, Voice Guard, Insights, About, risk bar, freeze
overlay, error handling). Add one new feature: a **BuzzerAlert** that plays
a short buzzer sound and shows a warning banner when the scam score
reaches `THREAT_LIMIT = 70`.

## Architecture

```
/app
├── backend/                 # existing FastAPI (Iki) — CORS enabled for mobile
│   └── app/main.py          # ws /ws/live and /api/ws/call-stream
├── frontend/                # existing Next.js site (unchanged)
└── iki-mobile/              # NEW Expo React-Native TypeScript app
    ├── App.tsx
    ├── app.json             # RECORD_AUDIO + NSMicrophoneUsageDescription
    ├── package.json         # expo, expo-av, expo-file-system, react-navigation
    ├── assets/              # susagi-logo.png, susagi-icon.png, buzzer.mp3
    └── src/
        ├── components/      # BuzzerAlert, ErrorBanner, RiskVerdictPanel,
        │                    # MessageList, FreezeOverlay
        ├── hooks/           # useLiveGuard, useVoiceGuard
        ├── navigation/      # AppNavigator (native stack + bottom tabs)
        ├── screens/         # LiveGuard, VoiceGuard, Insights, About
        └── utils/           # api, theme (Susagi theme + THREAT_LIMIT)
```

## User personas
- Everyday user unsure whether an SMS / DM / voice call is a scam.
- Runs Iki on Expo Go on their own phone; wants an audible + visual alarm
  the moment risk crosses the threshold.

## Core requirements (static)
- Susagi minimal theme (white bg, dark-gray text, teal accent, existing
  logos for splash/icon).
- Bottom-tab navigation: Live · Voice · Insights · About.
- Real-time WebSockets to backend for both guards.
- Buzzer + warning banner + freeze overlay when score ≥ 70 (fires **once**
  per crossing, guarded by `useRef`).
- No feature additions beyond the buzzer requirement.

## What's been implemented
- **2026-01** — Expo project scaffold (`iki-mobile`), Susagi theme,
  navigation, all screens, hooks, components, buzzer asset, CORS
  middleware on FastAPI.
- **2026-01** — Voice Guard rewritten to use `expo-av` LINEAR_PCM WAV
  recording + `expo-file-system` base64 read + 44-byte header strip so
  raw 16 kHz mono PCM is streamed over `/api/ws/call-stream` (matches
  Vosk's contract). Dropped `react-native-audio-recorder-player`.
- **2026-01** — Android-in-Expo-Go PCM limitation is detected and
  surfaced as an actionable banner (`platformNote`).
- **2026-01** — README with end-to-end run/build instructions.

## Prioritized backlog

### P0 (must-have) — done
- [x] Buzzer + warning banner + freeze overlay at score ≥ 70
- [x] Live Guard WS parity with website
- [x] Voice Guard streams raw PCM Vosk can consume

### P1 (should-have)
- [ ] Android dev-client build with a native PCM recorder module for full
  Android parity outside iOS.
- [ ] Pin `numpy` in `/app/backend/requirements.txt` to `>=1.26,<2.0` to
  avoid the historic `numpy==2.5.2` install failure. *(User asked to defer.)*
- [ ] Configurable `THREAT_LIMIT` from a settings screen.

### P2 (nice-to-have)
- [ ] Haptics + vibration alongside the buzzer.
- [ ] Screenshot / share-to-Iki system share-sheet handler.
- [ ] Offline history cache via `AsyncStorage`.

## Next tasks
1. User configures `EXPO_PUBLIC_API_URL` to their LAN backend host and runs
   `npx expo start`.
2. On iOS device or Simulator, verify:
   - Live Guard: buzzer + banner at score ≥ 70
   - Voice Guard: mic permission → speak → transcription arrives, score
     updates, buzzer fires when threshold is crossed.
3. When ready for Android production, build a dev client with a native
   PCM streamer module.

## Testing status
- TypeScript project compiles clean (`tsc --noEmit`).
- Live end-to-end runtime testing deferred (per user choice) — mobile
  needs to run on user's own device/Simulator against their LAN backend.
