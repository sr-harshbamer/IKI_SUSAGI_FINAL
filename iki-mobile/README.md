# iki-mobile

A native Expo React-Native client that mirrors the Iki website (Live Guard,
Voice Guard, Insights, About) with a **buzzer alert** whenever the scam score
crosses `THREAT_LIMIT = 70`.

## Susagi theme

- White canvas, dark-gray primary text (`#111827`), teal accent (`#0D9488`)
- Bottom-tab navigation: Live · Voice · Insights · About
- Red freeze overlay + `⚠️ High-risk scam detected!` banner + short buzzer at
  or above the threat threshold (fires once per crossing)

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
npx expo start   # scan the QR code from Expo Go
```

Test flow:

- **Live Guard** — type suspicious messages; watch score, risk bar, freeze
  overlay, and buzzer trigger at score ≥ 70.
- **Voice Guard** — grant mic permission; speak; the app streams raw 16 kHz
  mono PCM to `/api/ws/call-stream`; transcript, score, and buzzer update
  live.
- **Insights / About** — mirrors the website content.

## Voice Guard audio contract

The backend WebSocket `/api/ws/call-stream` uses Vosk `KaldiRecognizer` and
expects continuous raw **16 kHz mono 16-bit little-endian PCM**.

Implementation (`src/hooks/useVoiceGuard.ts`):

1. `expo-av` records 1.5 s segments in `LINEAR_PCM` WAV format.
2. Each segment is read via `expo-file-system` as base64, decoded to a
   `Uint8Array`, and the 44-byte RIFF/WAVE header is stripped.
3. Remaining raw PCM bytes are shipped as a binary WebSocket frame.

> ⚠️ **Android + Expo Go caveat**: Android's stock MediaRecorder in Expo Go
> cannot emit raw PCM — it produces an MPEG-4 container Vosk cannot decode.
> The hook detects this and surfaces a friendly banner. For Android
> production use, build a dev client with a native PCM recorder module (e.g.
> `react-native-live-audio-stream`) or run on iOS/Simulator, where LINEAR_PCM
> is native.

## Buzzer alert

`src/components/BuzzerAlert.tsx` watches the current score. When it crosses
`THREAT_LIMIT = 70` from below, it:

1. Plays `assets/buzzer.mp3` once via `expo-av`.
2. Renders the `⚠️ High-risk scam detected!` banner (styled from
   `ErrorBanner`).
3. Leaves the red `FreezeOverlay` from the parent screen in place.

A `useRef` guard prevents repeat plays while the score stays above the limit.

## Production build

```
eas build --platform all
# or per-platform: eas build --platform android / ios
```
