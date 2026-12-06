# Roadmap and acceptance gates

Phase 0 is in progress; issue #1 and draft PR #2 track evidence. This ten-phase revision reconciles the expanded research brief with earlier planning. Existing browser experiment preserved; narrow prototypes now cover parts of Phases 1–3 and 5, but no phase acceptance gate has been signed off. Accessibility, security, reliability and testing apply continuously, not just at release. A failed experiment can yield a documented unsupported capability and a safe fallback; never claim a pass without evidence.

| Phase | Scope | Acceptance gate |
|---|---|---|
| 0 Research & architecture | Upstream and competitor audit, terms/licenses, hosting, LIVE and TTS experiments, mobile/PWA feasibility, accessibility, privacy and risks | Reviewed evidence for six POCs in FEASIBILITY_MATRIX.md; decide supported baseline/fallback, record blockers; no unverified dependency adoption |
| 1 Accessible foundation | Installable PWA, responsive navigation, simulator/demo, event normalization, IndexedDB/settings, durable event ledger/queue skeleton | Offline simulator and safe updates; keyboard and VoiceOver/TalkBack basic journeys; 10k synthetic events accounted for |
| 2 LIVE connection | Selected permitted adapter, relay, session and reconnect/backoff, status, explicit sequence gaps | Authorized real LIVE events observed and compared with known events; no lost received events silently; recovery and quota evidence |
| 3 Core TTS | System voices, persistent queue, comments/gifts/follows, templates, adaptive rate, pitch/volume, optional filters, replay and accessible settings | Real LIVE on second device; all received eligible interactions accounted for; pause/collect, resume, failure/retry and crash recovery |
| 4 Mobile/background | Single-phone experiments, compact controls, Media Session/PiP where supported, wake lock, Bluetooth and performance | iOS/Android independently tested with actual LIVE; no disruption to host audio; publish limitations and fallback |
| 5 AI voices/multilingual | Local neural models, optional offline voice packs, Malay/English/rojak pronunciation, language switching and device-adaptive fallback | Pinned license review; mobile latency/memory/battery and listener evidence; no mandatory downloads or paid APIs |
| 6 Voice commands & accessibility | Optional recognition, Malay/English commands, confirmation, hands-free control, screen reader coordination | Commands cannot execute from chat; audio self-trigger and mic coexistence tested; independent manual alternative and blind-user feedback |
| 7 Audience interaction | Nooir Co-host spoken FAQ replies, declarative rules, sounds, alerts, goals, leaderboards, polls/games and overlays | Approved FAQ grounding, safe fallback, audible LIVE verification; rules sandboxed, tested; core speech queue and accessibility regressions prevented |
| 8 Analytics/extensions/platforms | Local history, export and summaries, safe plugin design, YouTube/Twitch/Kick, multistream; native companion only if justified and approved | Separate and combined connector tests; safe extensibility, privacy/export and platform capability matrix |
| 9 Public release readiness | Security, licenses, performance, accessibility, real hardware, guides and deployment review | Four-hour sessions, independent blind-user journeys, license/security gates, verified support matrix and explicit release approval |

A personal-use preview can be considered after Phase 3 passes; later phases are not prerequisites for basic listening. Phase 0 may contain narrow experiments that inform later gates without implementing those phases.

## Phase 5 expansion — Nooir Voice Studio (planned 2026-12-05)

Keep Nooir Voice within this repository as a modular extension of the existing speech package, with a standalone accessible web/PWA route that works without a LIVE connection. Preserve the existing phase order and Phase 3 personal-preview gate; advanced voices must not delay core listening. No separate repository or native app required.

| Milestone | Scope and acceptance gate |
|---|---|
| 5A Shared voice engine | Provider-neutral speech interface, capability detection, cancellation/completion/error semantics, native TTS fallback; maintain durable queue accounting and host audio. Existing system voice pitch/rate/volume and event-specific settings remain available. |
| 5B Neural voice library | Evaluate existing engines (VoxCPM2, Kokoro, Qwen3-TTS, Chatterbox and browser/ONNX/WASM implementations as appropriate). Review pinned code, model-weight and voice-data licenses separately; benchmark before selecting. Optional voice packs; no mandatory model downloads. |
| 5C Voice customization | Accessible Voice Studio with editable name, base voice, pitch, rate, supported style/emotion, sample text and preview; disclose unsupported controls instead of silently ignoring them. Save local presets and assign per event type. |
| 5D Original AI voice design | Text-description-to-voice where supported, multiple previews, save a stable reproducible voice identity/reference, no training from scratch required. Include English, Malay and rojak test samples; do not promise accent quality before listener evaluation. |
| 5E Consent-based voice cloning | Record/upload a short authorized sample, preview and save privately; explicit informed consent, purpose limitation, deletion and revocation of stored samples/profiles; safeguards against impersonation and unauthorized cloning. No public clone sharing by default. |
| 5F Presets and standalone TTS | Versioned import/export, language and pronunciation dictionary, event-specific mapping, independent text-to-speech page and audio export where the provider permits it. Validate untrusted imports, exclude raw voice recordings and credentials from default exports, offer keyboard/screen-reader access. |
| 5G Offline and community experiments | Device-adaptive local generation, optional offline packs and storage controls; community sharing of original, redistributable voices only after moderation, provenance, license and privacy review. No public sharing service, paid API or GPU hosting without explicit approval. |

### Phase 5 release and feasibility requirements

- Web/PWA first: iPhone/iPad Safari and Android Chrome/PWA are equal priorities; desktop also tested. Compare native speech, local AI and optional explicitly approved remote providers. Browser acceleration, offline inference, background playback and single-phone operation are feasibility claims only until verified on real hardware.
- Free-first and local-first. No compulsory account, paid API, cloud GPU, model download or voice upload. Remote speech/voice creation requires informed opt-in and disclosure of text/sample transfer, retention and cost. Native speech always remains available when supported.
- Measure cold/warm time to first audio, sustained real-time factor, queue lag, memory, model download/storage size, battery, thermal behavior, failures/cancellation and audio focus on representative devices. Define acceptance budgets from evidence before enabling neural LIVE speech; fallback visibly and accessibly when unsupported or too slow. Never mark an unspoken event announced or silently drop events.
- Verify Malay/English mixed sentences, Malaysian pronunciation, usernames, gifts and code-switching with listener feedback. Preserve voice consistency across previews and repeated utterances. Provider capability and language support must be verified rather than assumed.
- VoiceOver, TalkBack, keyboard and desktop screen-reader journeys for create, preview, save, assign, import/export and delete. Accessible status, recording consent and errors; coordinate preview and application speech with assistive technology. No microphone required for customization or AI design.
- Test private voice assets, consent workflow, deletion, malformed presets, untrusted chat text, provider outages and native fallback. Keep personal samples out of GitHub, logs and fixtures; do not deploy public voice sharing until safeguards are reviewed.
- Keep reusable interfaces independent of LIVE event types so a future Nooir Hub integration is possible; no changes to other repositories are part of this roadmap.

## Phase 7 expansion — Nooir Co-host (spoken FAQ assistant)

Owner direction: free and easy to set up, web-first, **speak answers aloud**, not post replies to platform chat. Keep optional and separate from the core reader; do not delay Phase 3 personal-use listening. No compulsory account, paid AI API, API key, cloud model, extra computer, or model download for the FAQ feature itself. Existing local speech provider is the default when supported.

| Milestone | Scope and acceptance gate |
|---|---|
| 7A Simple FAQ setup | Turn on Co-host, add question/answer and optional alternative phrases in Malay/English/rojak, preview aloud, save locally. Offer editable starter examples, paste FAQ text or import a simple CSV/JSON template; no advanced configuration required. Validate size/schema; export and delete locally; no credentials or private records required. |
| 7B Free matching | Deterministic normalized phrase/word matching, explicit aliases, negation and ambiguity checks, product/context selection, optional validity dates for prices/promotions. No guess on conflicting, expired or low-confidence entries. Speak only the approved answer; unknown questions retain ordinary reading. Optional lightweight semantic matching later only if local/free, reviewed and benchmarked; never require AI generation. |
| 7C Spoken co-host | Reader mode remains default; optional preview/approve and automatic approved FAQ modes. Announce question and answer through existing speech queue, using selected local voice. Per-FAQ cooldown, fair scheduling, pause/cancel and explicit answer/fallback receipts; no silently lost comments, duplicate speech on transport retry, or chat-triggered execution. Keep creator commands separate from audience input. |
| 7D Reference expansion | Optional local TXT/CSV/JSON and subsequently PDF/DOCX extraction after parser review. Creator reviews extracted facts and approves answers before automatic use. Website URLs are optional reference labels initially; automated retrieval and semantic indexing require separate privacy/licensing/security review. No model download or paid service required. |
| 7E Real LIVE audio and accessible acceptance | Test on Android and iOS separately, including speaker-to-mic/second-device fallback where appropriate, echo and self-trigger prevention, host audio, Bluetooth, app switching and VoiceOver/TalkBack. Do not promise same-phone audience audibility before actual LIVE verification. No platform chat posting, new posting permissions or impersonation; actual LIVE receipt still requires authorized access. |

Default setup target: enable Co-host → add/paste FAQs → preview a spoken answer → choose manual approval or automatic FAQ response. Nooor must not invent prices, links, discounts or product specifications; expired/ambiguous/unknown questions fall back to reading the comment. Keep all FAQ data on-device by default and use text-only rendering. Optional advanced capabilities must not increase the mandatory setup burden or cost. Measure matching and response latency, speech-queue impact, multilingual ambiguity, cooldown accounting, privacy, and accessibility. Offline matching is feasible independently of the network required to receive actual LIVE events.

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

Next action: verify the integrated ordered-event simulator, obtain actual phone preview and authorized LIVE evidence, then proceed through the remaining Phase 0–3 acceptance gates. Advanced Voice Studio does not block personal-use listening.

## Evidence checkpoint — 5 December 2026
Baseline 65/65 automated cases passed at 2894690e16f5faef7a00e0901e3dbaddca984f7b ([CI 47473064030](https://github.com/toshio2011/nooir-live/actions/runs/47473064030)). No gate closed: 0 requires real connector/phone/voice/host evidence; 1 requires actual install, VoiceOver/TalkBack and safe update evidence; 2 requires authorized LIVE and transport/hosting validation; 3 requires actual LIVE listening on a second device. 4 pending real mobile; 5 benchmark and injected Yati adapter contracts only, license and runtime gates remain; 6 automated accessibility foundation, no recognition implemented; 7–9 planned. Voice Studio 5A–5G remain in roadmap, not prerequisites to Phase 3. No whole-project percentage claimed. Current integration adds ordered simulated receipt/replay controls and shared playback in the PWA, with distinct original-sample and ordered-session queues. New case pending CI (66 authored). No automatic continuous arrivals, real network replay or deployed site. Manual preview workflow remains pinned to the older verified candidate; do not silently change or deploy it. A future upgrade needs explicit testing of database schema v1 to v3 and service-worker updates on the published origin; older app may be unable to reopen newer database schema, so do not assume safe downgrade.
