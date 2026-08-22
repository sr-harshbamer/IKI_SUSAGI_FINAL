# Iki Mobile PRD

## Original problem statement
Convert the existing Iki/SuSagi Next.js and FastAPI product into a real-time Expo React Native app with Live Guard, Voice Guard, Insights, About, risk verdicts, freeze overlay, error handling, and a buzzer warning whenever a guard score reaches 70.

## Architecture decisions
- Expo SDK 51 with React Native, React Navigation native stack and bottom tabs.
- REST calls use Axios and `EXPO_PUBLIC_API_URL`; WebSockets derive their URL from the same variable.
- Shared Susagi theme and `THREAT_LIMIT = 70` live in `src/utils/theme.ts`.
- Existing public logo assets were copied into `iki-mobile/assets`; a generated 0.5-second MPEG buzzer is bundled.
- FastAPI keeps wildcard CORS and now allows credentials for Expo/mobile clients.

## Implemented
- New `/app/iki-mobile` Expo project with app config, permissions, splash/icon, environment template, navigation, screens, hooks, and shared components.
- Live Guard connects to `/ws/live`, sends messages, tracks semantic/escalation updates, supports reset/error state, and freezes at the threat limit.
- Voice Guard requests microphone permission, opens `/api/ws/call-stream`, records 16 kHz mono configuration, streams closed recording segments, and displays transcript/risk/freeze state.
- BuzzerAlert plays once per threshold crossing and displays “⚠️ High-risk scam detected!”.
- Insights loads insights/history/escalations; About reproduces the platform explanation and six output layers.

## Backlog
- P0: Validate native audio capture on a physical Android and iOS device; the listed recorder package exposes file segments rather than guaranteed raw PCM frames on every platform.
- P1: Replace the local `.env` loopback URL with the computer’s LAN backend URL before scanning Expo Go on a physical device.
- P2: Tighten CORS to explicit mobile origins for production.

## Verification
- TypeScript check passes.
- Expo config resolves permissions and bundled assets.
- Buzzer asset has a valid MPEG audio header.
- Full Expo export is blocked in this container by its incompatible Hermes binary; backend dependency installation is blocked by the repository’s pinned NumPy version for this Python runtime.