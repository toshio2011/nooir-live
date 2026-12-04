# Roadmap and acceptance gates

Phase 0 is in progress; issue #1 and draft PR #2 track evidence. This ten-phase revision reconciles the expanded research brief with earlier planning. Existing browser experiment preserved; no later phase started. Accessibility, security, reliability and testing apply continuously, not just at release. A failed experiment can yield a documented unsupported capability and a safe fallback; never claim a pass without evidence.

| Phase | Scope | Acceptance gate |
|---|---|---|
| 0 Research & architecture | Upstream and competitor audit, terms/licenses, hosting, LIVE and TTS experiments, mobile/PWA feasibility, accessibility, privacy and risks | Reviewed evidence for six POCs in FEASIBILITY_MATRIX.md; decide supported baseline/fallback, record blockers; no unverified dependency adoption |
| 1 Accessible foundation | Installable PWA, responsive navigation, simulator/demo, event normalization, IndexedDB/settings, durable event ledger/queue skeleton | Offline simulator and safe updates; keyboard and VoiceOver/TalkBack basic journeys; 10k synthetic events accounted for |
| 2 LIVE connection | Selected permitted adapter, relay, session and reconnect/backoff, status, explicit sequence gaps | Authorized real LIVE events observed and compared with known events; no lost received events silently; recovery and quota evidence |
| 3 Core TTS | System voices, persistent queue, comments/gifts/follows, templates, adaptive rate, pitch/volume, optional filters, replay and accessible settings | Real LIVE on second device; all received eligible interactions accounted for; pause/collect, resume, failure/retry and crash recovery |
| 4 Mobile/background | Single-phone experiments, compact controls, Media Session/PiP where supported, wake lock, Bluetooth and performance | iOS/Android independently tested with actual LIVE; no disruption to host audio; publish limitations and fallback |
| 5 AI voices/multilingual | Local neural models, optional offline voice packs, Malay/English/rojak pronunciation, language switching and device-adaptive fallback | Pinned license review; mobile latency/memory/battery and listener evidence; no mandatory downloads or paid APIs |
| 6 Voice commands & accessibility | Optional recognition, Malay/English commands, confirmation, hands-free control, screen reader coordination | Commands cannot execute from chat; audio self-trigger and mic coexistence tested; independent manual alternative and blind-user feedback |
| 7 Audience interaction | Declarative rules, sounds, alerts, goals, leaderboards, polls/games and overlays | Rules sandboxed, tested; core speech queue and accessibility regressions prevented |
| 8 Analytics/extensions/platforms | Local history, export and summaries, safe plugin design, YouTube/Twitch/Kick, multistream; native companion only if justified and approved | Separate and combined connector tests; safe extensibility, privacy/export and platform capability matrix |
| 9 Public release readiness | Security, licenses, performance, accessibility, real hardware, guides and deployment review | Four-hour sessions, independent blind-user journeys, license/security gates, verified support matrix and explicit release approval |

A personal-use preview can be considered after Phase 3 passes; later phases are not prerequisites for basic listening. Phase 0 may contain narrow experiments that inform later gates without implementing those phases.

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
