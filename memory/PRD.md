# Iki Mobile — PRD

## Original problem statement
Turn the existing Iki repo (Next.js site + FastAPI backend) into a fully
functional Expo React-Native app that reproduces the current website
features (Live Guard, Voice Guard, Insights, About, risk bar, freeze
overlay, error handling). Add a **BuzzerAlert** that plays a short buzzer
sound and shows a warning banner when the scam score reaches the threat
limit.

## Architecture

```
/app
├── backend/                 # existing FastAPI (Iki) — CORS enabled for mobile
│   └── app/main.py          # ws /ws/live and /api/ws/call-stream
├── frontend/                # existing Next.js site (unchanged)
└── iki-mobile/              # Expo React-Native TypeScript app
    ├── App.tsx              # Settings + Watchlist + Digest + SharedText
    │                        # providers, ShareIntentGate → AppNavigator
    ├── app.json             # RECORD_AUDIO + VIBRATE + NSMicrophoneUsage +
    │                        # iki:// scheme + text/plain SEND intent +
    │                        # expo-share-intent plugin
    ├── eas.json             # dev-client / preview / production profiles
    ├── package.json
    ├── assets/              # susagi logos + buzzer.mp3
    └── src/
        ├── components/      # BuzzerAlert, ErrorBanner, RiskVerdictPanel,
        │                    # MessageList, FreezeOverlay, ShareIntentGate
        ├── context/         # SettingsContext (threshold + redaction),
        │                    # WatchlistContext, DigestContext,
        │                    # SharedTextContext
        ├── hooks/           # useLiveGuard (senderId-aware), useVoiceGuard
        │                    # (Android native PCM + iOS expo-av)
        ├── navigation/      # AppNavigator (5-tab bar + iki:// deep links)
        ├── screens/         # LiveGuard, VoiceGuard, Insights, About,
        │                    # Settings
        └── utils/           # api, theme, redact
```

## User personas
- Everyday user unsure whether an SMS / DM / voice call is a scam.
- Wants to tune how aggressive the alarm is per-sender.
- Wants to see how much Iki is actually protecting them, and share
  screenshots without leaking secrets.

## Core requirements (static)
- Susagi minimal theme (white bg, dark-gray text, teal accent).
- Bottom-tab navigation: Live · Voice · Insights · About · Settings.
- Real-time WebSockets to backend for both guards.
- Buzzer + warning banner + freeze overlay when score ≥ effective
  threshold (fires once per crossing, guarded by `useRef`).
- Haptics fire alongside the buzzer for silent phones.
- User-tunable threshold persisted in AsyncStorage (30–95).
- Watchlist contacts: senders you mark as risky get a threshold that's
  20 points stricter (min 30).
- Transcript redaction: bleep phone numbers, OTPs, UPIs, cards, CVVs
  from Voice Guard's live transcript. User-toggleable, default on.
- Weekly Safety Digest: an in-app rollup of everything Iki alerted on
  in the last 7 days, top of Insights.
- Share sheet + `iki://` deep links prefill Live Guard's composer.

## What's been implemented
- **2026-01** — Expo scaffold, Susagi theme, navigation, all screens,
  hooks, components, buzzer asset, CORS on FastAPI backend.
- **2026-01** — Raw PCM streaming (iOS via expo-av LINEAR_PCM + header
  strip; Android dev client via react-native-live-audio-stream lazy
  require).
- **2026-01** — Buzzer + haptics (`expo-haptics` Error notification +
  heavy impact pulse alongside sound).
- **2026-01** — Configurable threshold: `SettingsContext` with ±5
  steppers, presets 50/60/70/80/90, reset-to-default, persisted.
- **2026-01** — Share to Iki: `iki://` URL scheme + `text/plain`
  SEND intent filter + `expo-share-intent` plugin +
  `ShareIntentGate` bridge component.
- **2026-01** — Watchlist Contacts: `WatchlistContext` (AsyncStorage-
  backed sender list), `effectiveThreshold(base, sender)` computes a
  20-point stricter cap when watched. Live Guard exposes a sender
  input + one-tap Watch toggle; the risk panel shows a `Watchlist`
  badge and adjusted threshold; `BuzzerAlert` accepts a per-instance
  threshold override.
- **2026-01** — Voice transcript redaction: `utils/redact.ts` supports
  three modes — Off / Balanced / Strict. Balanced catches cards, UPIs,
  phones, OTPs, IBANs, CVVs. Strict layers on full emails, currency-
  with-digits, alphanumeric refs, and any standalone 3-digit run;
  strict extras run BEFORE balanced so greedier balanced patterns
  don't leave bare `.com` / currency suffixes behind. `SettingsContext`
  stores `redactionMode` (with legacy boolean migration on first read).
  Settings screen exposes a 3-segment control; VoiceGuardScreen renders
  `redactTranscript(transcript, mode)` live with an in-header status
  chip.
- **2026-01** — Share Safe Screenshot: VoiceGuardScreen has a
  "Share safe screenshot" button that opens the native share sheet
  (React Native `Share.share`) with the currently-redacted transcript
  prefixed by an identifying header. Disabled until there's transcript
  to share, and shows an amber warning line if redaction is Off so
  users don't accidentally leak raw numbers.
- **2026-01** — Copy Transcript: a Copy button sits next to Share in
  VoiceGuardScreen. Uses `expo-clipboard` `setStringAsync` to copy the
  redacted transcript, flips to "Copied ✓" for 1.8 s, and shares the
  same disabled/warning state as Share.
- **2026-01** — Silent Test Alert: `utils/buzzerFx.ts` extracts the
  haptics + sound stack into `fireBuzzerFx()`. `BuzzerAlert` and the
  new `TestAlertModal` both call it so real alerts and previews can
  never drift out of sync. Settings screen has a "Run a demo alert"
  button that opens a modal with the same warning banner and freeze
  overlay a real alert renders; auto-dismisses in 3.5 s and shows a
  live countdown on the dismiss button.
- **2026-01** — Voice Auto-Stop: `SettingsContext` adds
  `voiceAutoStopSeconds` (0 / 30 / 60 / 120, default 30) persisted in
  AsyncStorage. `useVoiceGuard` arms an idle timer at recording start
  and re-arms it on every non-empty transcript event. Hook exposes
  `autoStopAt` for the UI countdown.
- **2026-01** — Background Voice Guard: `SettingsContext` adds
  `backgroundListening` (default off, persisted). `utils/backgroundService.ts`
  starts a sticky notification + keep-awake. `useVoiceGuard` bridges
  `AppState` to start/stop the service. app.json declares iOS
  `UIBackgroundModes` and Android FG service + notification permissions.
- **2026-01** — Call Detection auto-start + Caller Preview:
  `SettingsContext` adds `autoStartOnCall` (default off, persisted).
  `AutoStartContext` now carries both a one-shot pending flag AND a
  best-effort `callerNumber` (Android reads it via READ_PHONE_STATE +
  READ_CALL_LOG; iOS returns null because CallKit hides the number).
  `CallDetectionBridge` lazy-requires `react-native-call-detection`,
  passes `readPhoneNumberAndroid=true`, subscribes when the toggle is
  on, and on Incoming/Offhook/Connected/Dialing states signals the
  pending flag + writes the caller number + navigates to the Voice
  tab. Missed/Disconnected clears both. VoiceGuardScreen renders a
  Susagi-teal caller-preview card (turns red-tinted when the number
  is on the user's watchlist) with a one-tap ★ Watch toggle, a
  "Clear" link, and effective-threshold recalculation via
  `WatchlistContext.effectiveThreshold`. `BuzzerAlert`,
  `FreezeOverlay`, and `RiskVerdictPanel` all use the effective
  threshold so watched callers trip the alarm 20 points earlier.
  Digest events log the caller number too. app.json adds
  `READ_PHONE_STATE` and `READ_CALL_LOG` Android permissions.
- **2026-01** — Weekly Safety Digest: `DigestContext` stores triggered
  events (source, score, category, senderId, buzzer, ts) in
  AsyncStorage, keeps a two-week rolling buffer (max 200 events), and
  exposes `weekSummary()`. Live Guard + Voice Guard call `log(...)`
  from their `BuzzerAlert onTrigger` handler. InsightsScreen shows a
  Weekly Digest card at the top with total alerts, buzzers fired, top
  score, top categories, and per-source split.

## Prioritized backlog

### P0 — done
- [x] Buzzer + warning banner + freeze overlay at score ≥ threshold
- [x] Live Guard WS parity with website
- [x] Voice Guard raw PCM (iOS + Android dev client)
- [x] Configurable threshold with persistence
- [x] Haptics alongside buzzer
- [x] OS share sheet + deep link into Live Guard
- [x] Watchlist Contacts with per-sender stricter threshold
- [x] Voice transcript redaction (Off / Balanced / Strict)
- [x] Weekly Safety Digest on Insights
- [x] Share Safe Screenshot (native share sheet with redacted transcript)
- [x] Copy Transcript (`expo-clipboard`, "Copied ✓" feedback)
- [x] Silent Test Alert (Settings-launched modal reusing the real buzzer stack)
- [x] Voice Auto-Stop (idle timer resets on speech; 0/30/60/120 s)
- [x] Background Voice Guard (iOS UIBackgroundModes + Android FG service notification)
- [x] Call Detection auto-start (react-native-call-detection lazy bridge)
- [x] Caller Preview in Voice Guard (number + watchlist cross-check)

### P1
- [ ] Pin `numpy` in `/app/backend/requirements.txt` to `>=1.26,<2.0`.
- [ ] Automated Detox / Maestro flow: change threshold, add a sender to
  watchlist, send a synthetic high-score message, assert banner + freeze
  render together; toggle redaction, assert transcript bleeps update.
- [ ] Digest push notification once per week via `expo-notifications`.

### P2
- [ ] Native iOS Share Extension polish (icon, group identifier).
- [ ] Multi-preset threshold profiles (Family / Solo / Aggressive) that
  layer over the watchlist rule.
- [ ] Export digest as PDF / share-sheet payload.

## Testing status
- TypeScript project compiles clean (`tsc --noEmit`).
- Redaction regex smoke-tested against OTP, phone, UPI, card+CVV, and
  benign strings — all bleeped correctly, benign text untouched.
- Live end-to-end runtime testing deferred to user's own device.

## Next tasks
1. User configures `EXPO_PUBLIC_API_URL` to their LAN backend host.
2. iOS or Expo Go smoke test:
   - Add a sender to the watchlist in Settings, send a message from
     Live Guard with that sender, confirm the banner + freeze fire at a
     lower score.
   - Toggle redaction off, speak in Voice Guard, confirm the transcript
     shows raw numbers; toggle back on, confirm bleeps return.
   - Trigger a couple of alerts, then open Insights and confirm the
     Weekly Digest card populated.
3. `eas build --profile development --platform android` to unlock the
   native PCM path and the system share sheet.
