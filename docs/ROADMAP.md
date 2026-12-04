# Roadmap and acceptance gates

All phases pending as of 2026-12-04. Priorities are proposed; do not claim tests passed without evidence.

0. Feasibility: validate free TikTok connector, hosting, foreground local TTS, PWA installation, background audio, same-phone streaming and microphone conflicts on iOS and Android. Record versions, limitations and test evidence; separate-device fallback. No paid service commitments.
1. Core web prototype: normalized events, persistent queue, comments/gifts/follows, simulator, speech controls, accessible mobile dashboard. Real LIVE on second device is gate.
2. Installable PWA and accessibility: manifest/icons, safe service worker, offline simulator, update/recovery, iOS VoiceOver and Android TalkBack manual journeys; equally supported normal browser. No store distribution.
3. Voice assistant and background experiments: English/Malay commands, push-to-talk, confirmations, optional wake word, media controls, desktop PiP; same-phone only if real LIVE remains intact.
4. Interaction center and analytics: event/action rules, soundboard, goals, leaderboards, history/export, polls, giveaways/timers and accessible alerts.
5. Multi-platform: YouTube, Twitch, Kick, then simultaneous streams; investigate additional platforms separately.
6. Personal stable/beta: long-session tests, privacy/license review, volunteer accessibility testing, setup docs, verified web deployment. Native apps only if a proven critical web limitation warrants reconsideration.

## Test requirements
- 10,000 simulated events: all eligible received events accounted for; no intentional loss; duplicate IDs not double-enqueued; identical comments with distinct IDs preserved.
- Gift streak quantity, fair priority, speech error/retry, pause/collect, queue drain, restart and connection loss, explicit gap warning and storage failure.
- Four-hour session, reconnect/backoff, free host cold start and quota constraints. Test actual platform delivery separately from simulator.
- PWA installation on supported platforms; offline simulator; update during queue activity without loss; storage isolation and eviction handling.
- Actual one-phone streaming with app switching, lock screen, Bluetooth and microphone; no claim of working background playback until verified.
- Voice assistant self-trigger/acoustic tests and chat injection defense; never interrupt host microphone.
- Manual accessibility matrix from ACCESSIBILITY.md; automated CI tests, typecheck, lint and dependency review.
- Security: no secret leakage, cross-session access, unsafe HTML, or unauthorized microphone use.
- Publish test evidence, known limitations and supported platform matrix; separate simulated, automated and real-device results.

Next action: Phase 0 proof of concept, then core simulator and queue tests before building advanced UI.
