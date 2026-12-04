# Phase 0 — feasibility evidence

Tracking: issue #1. Status: in progress, not passed.

## Documentation review (2026-12-04)
- https://www.npmjs.com/package/tiktok-live-connector : unofficial Node connector; Euler Stream signing with free community rate limits. Actual connection and terms review pending.
- https://render.com/docs/free and https://render.com/docs/websocket : free Node hosting supports WebSocket; 750 instance hours/workspace/month; 15-minute inbound-idle shutdown and ephemeral storage. No deployment created; quota and cold-start tests pending.
- https://developer.mozilla.org/en-US/docs/Web/API/Web_Speech_API/Using_the_Web_Speech_API : browser speech APIs exist, recognition and local language support vary. API availability is not background playback evidence.

## Browser experiment
Serve experiments/browser via a local HTTP static server (localhost), or approved HTTPS test hosting for phones. No dependencies or external audio APIs in this harness. No public deployment authorized yet. The queue is intentionally in memory, not the Phase 1 durable queue. Only voices reported local are selected; if none exist, speech stops without dropping the sample. Microphone detection only; no recognition or capture. SVG app icon is provisional; platform-specific PNG/touch icons and real installability remain pending.

Manual steps: open page, inspect capabilities, add six interactions, start speech, pause mid-item, add more interactions, resume and verify sequence; repeat last, test English/Malay voices and speeds. Verify every sample is audible and count callbacks; callbacks alone are not proof of audio. Switch apps, lock/unlock, return, inspect lifecycle log. Install where available and retest, including offline shell after first successful load. Use VoiceOver/TalkBack and keyboard only. Record device/OS/browser/voice, installed vs tab, expected vs actual, errors and whether actual speech was audible. No real chat content in reports.

## Evidence matrix
| Test | Status |
| --- | --- |
| Connector/hosting documentation | Reviewed, operational tests pending |
| Browser source | Prototype authored; execution pending |
| PWA install/offline | Pending |
| iPhone Safari/VoiceOver | Pending |
| Android Chrome/TalkBack | Pending |
| Background/screen-off/Bluetooth | Pending |
| Same-phone actual LIVE audio | Pending |
| TikTok connector actual events | Pending |
| Free host cold start/reconnect | Pending |
| Microphone coexistence | Pending |

No phase completion until explicit results and limitations are reviewed. If one-phone web operation is infeasible, keep the accessible separate-device workflow and report limitations instead of promising native parity.

## Expanded research pass
See [upstream inventory](UPSTREAM_REFERENCES.md), [feasibility matrix/ADRs/risks/POCs](FEASIBILITY_MATRIX.md) and [revised roadmap](ROADMAP.md). First-pass documentation findings only. TikLive and Tokio are additional connector candidates; Kecil-TTS Yati and Michael are priority Malay voice benchmarks. No dependencies added, runtime tests executed or hardware results obtained in this pass. Detailed pinned-source maintenance, licensing, model size and terms audits remain open. Existing browser experiment unchanged.

## Pinned connector audit
[CONNECTOR_AUDIT.md](CONNECTOR_AUDIT.md) records three exact revisions, manifest and license evidence, the documented TikLive relay loss risk, Tokio signer/reconnect source review, original connector hosted-service license conditions, and pending platform permission review. No real connection attempted. Continue synthetic tests and browser speech research independently. No production connector chosen.

## First regression suite
Added tests/browser-feasibility.test.mjs using Node's built-in test runner and a mocked DOM/speech API: explicit start and FIFO (including independent identical text), cancellation/stale callback, errors/retry, local voice/rate/volume, no local voice or synthesis, replay, manifest and offline shell static checks. GitHub Actions workflow added. Runs 47303751423 and 47303751895 were queued at first inspection; do not claim passing until results confirmed. Tests are synthetic and static, not browser-engine, actual audible speech, PWA install/offline or hardware evidence. Run locally with `node --test tests/browser-feasibility.test.mjs`. Reuse shortlist added to UPSTREAM_REFERENCES.md. No third-party runtime packages added.
