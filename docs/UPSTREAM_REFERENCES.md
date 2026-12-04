# Upstream research matrix — Phase 0
Reviewed 2026-12-04. This is a first-pass inventory, not dependency approval. Evidence: D = upstream documentation inspected; S = source/license text independently inspected; U = unverified; A = automated test; H = real hardware. None of the following have A/H evidence in Nooir Live. Maintenance recency, pinned revisions, transitive dependencies and full licenses remain to be audited before adoption. Source URLs are primary references.

## Connectors
| Candidate | Documented capabilities/constraints | License evidence | Disposition |
|---|---|---|---|
| [TikLive](https://github.com/talkaboutdesign/tiklive) | D: Node 22+/Bun, typed events, demo, library and relay; claims no external signer/login; private unofficial protocol; datacenter IP may be refused | D: MIT | First feasibility candidate ONLY after permitted-use review; stop on access denial |
| [TikTok-Live-Connector](https://github.com/zerodytrash/TikTok-Live-Connector) | D: Node, comments/gifts, Euler signing, optional session credential sharing is a privacy risk; free limits | D/S: modified AGPL, additional terms require exact review of pinned LICENSE | Compare; no credential sharing |
| [Tokio Connector](https://github.com/tokio-app/connector) | D: Node, Euler signing, reconnect/backoff and rate-limit errors, anonymous limit documented as 5/min; session not sent to signer by default per docs | D: MIT | Compare with first candidate |
| [TikTokLive](https://github.com/isaackogan/TikTokLive) | D: Python, Euler signing, free rate limits | D: modified AGPL | Reference/fallback, no Python service commitment |
| [TikTok Chat Reader](https://github.com/zerodytrash/TikTok-Chat-Reader) | D: demo of connector, web chat/gifts | U | Reference |

All remain unverified for actual LIVE delivery, reconnection gaps, host IP constraints, quota consumption, resource use, terms, auth requirements and privacy. Never bypass access restrictions. Prefer official APIs where available. Use authorized test streams and synthetic fixtures; no credential collection.

## Companion applications
| Candidate | Documented focus | License/decision |
|---|---|---|
| [Social Stream Ninja](https://github.com/steveseguin/social_stream) | D: multiple platforms, TTS/local engines, overlays, controls | GPL-3.0 per upstream; design reference, not copied |
| [TikTok LIVE Toolkit](https://github.com/onykage/tiktok-live-toolkit) | D: relay, trigger automation, OBS, loyalty, chatbot, analytics | U; reference |
| [TikTok Live TTS Studio](https://github.com/adesolabolu/tiktok-live-tts) | D: TTS studio, standalone installer | U; reference |
| [TikTok Live Overlay](https://github.com/albertusip/tiktok-live-overlay) | D: always-on-top desktop overlay, event and viewer stats | U; desktop design reference, not mobile capability |
| [Tokio](https://github.com/tokio-app/tokio) | D: event reactions, TikTok connector, Twitch API; unofficial YouTube/Kick chat approach | U application license; reference |
| [TikTok Overlay](https://github.com/ephrisian/TikTok-Overlay) | D: overlays, games | U; reference |
| [PlagComms](https://github.com/plagrizr/plagcomms) | D: multi-platform Windows dashboard, add-ons, overlays | U; reference |
| [MGI Stream](https://github.com/madgodinc/mgi-stream) | D: Windows/OBS chat TTS, Edge TTS | U; reference |

Compare actual event handling, queues, filtering, streaks, actions, overlays, floating controls, analytics, moderation, games, loyalty, alerts, browser processing and extension boundaries. All detailed source/maintenance/security audits pending. Do not assume that a public repository grants redistribution rights.

## TTS engines and models
| Candidate | Initial evidence | License status / next step |
|---|---|---|
| [Web Speech API](https://developer.mozilla.org/en-US/docs/Web/API/Web_Speech_API) | D: device-dependent voices, controls; localService flag; foreground baseline | Browser API; voice terms vary; real hardware test |
| [Kokoro](https://github.com/hexgrad/kokoro) | U in this audit; neural TTS candidate | Verify code/weights separately |
| [KittenTTS Web](https://github.com/KittenML/KittenTTS-web) | D: browser package | Verify code and every model, language support |
| [HeadTTS](https://github.com/met4citizen/HeadTTS) | D: Kokoro via WebGPU/WASM, local Node optional | S: MIT code LICENSE; model/dependency terms separately |
| [Piper](https://github.com/piper-tts/piper-tts.github.io) | U: reference site; locate current engine and voice cards | U; engine and voices separate |
| [eSpeak NG](https://github.com/espeak-ng/espeak-ng) | U: fallback/G2P candidate | Verify copyleft and WASM feasibility |
| [Sherpa ONNX](https://github.com/k2-fsa/sherpa-onnx) | U: candidate for TTS/ASR | Verify runtimes, models, licenses |
| [Edge TTS](https://github.com/rany2/edge-tts) | U: remote service candidate, not local/offline baseline | Review terms; no compulsory unofficial remote service |
| [Malaya Speech](https://github.com/malaysia-ai/malaya-speech) | U: Malay research candidate | Verify maintenance, model license and browser export |
| [Yati v0.5.0](https://huggingface.co/Suarify/kecil-tts-yati-v0.5.0) | D: Malay female voice, ONNX/Transformers.js tags | D: CC BY 4.0 current card; recent license change; pin revision and verify attribution/provenance |
| [Michael v0.2.1](https://huggingface.co/Suarify/kecil-tts-michael-v0.2.1) | D: Malay male voice, ONNX/Transformers.js tags | D: Apache-2.0 card; pin and verify model/code/dependency licenses |

Yati license change: https://huggingface.co/Suarify/kecil-tts-yati-v0.5.0/commit/cdd7bee793d337ed9e3859545de5ddb794ca8578 . Michael card: https://huggingface.co/Suarify/kecil-tts-michael-v0.2.1 . HeadTTS license: https://github.com/met4citizen/HeadTTS/blob/main/LICENSE . Connector license: https://github.com/zerodytrash/TikTok-Live-Connector/blob/ts-rewrite/LICENSE . Do not mistake the generic model-card pipeline example for tested compatibility. Record actual downloaded byte counts (model, phonemizer, runtime, caches), first/warm synthesis latency, real-time factor, memory, battery, offline behavior, WASM/WebGPU support, and native Malaysian listener ratings for Malay, English and rojak phrases. Models and pronunciation quality not tested. No voice packs redistributed yet.

## Recognition and web foundations
All below are research candidates (U for this pass unless otherwise noted); verify pinned license, current releases, browser support, model weights and dependency tree.
- [Whisper.cpp](https://github.com/ggml-org/whisper.cpp), [Vosk](https://github.com/alphacep/vosk-api), [Sherpa ONNX](https://github.com/k2-fsa/sherpa-onnx), [openWakeWord](https://github.com/dscripka/openWakeWord), [Transformers.js](https://github.com/huggingface/transformers.js): local speech recognition / wake word comparison. Optional, consent-based, no claim of privacy for browser recognition; measure Malay command accuracy, false triggers, battery, mic coexistence.
- [Dexie](https://github.com/dexie/Dexie.js): IndexedDB candidate.
- [Vite PWA](https://github.com/vite-pwa/vite-plugin-pwa): install/update candidate.
- [Playwright](https://github.com/microsoft/playwright), [axe-core](https://github.com/dequelabs/axe-core): browser regression and accessibility automation; not real-device or human screen reader evidence.
- [Twurple](https://github.com/twurple/twurple), [Google API client](https://github.com/googleapis/google-api-nodejs-client): future official platform adapters.

## License gate
No Nooir Live license chosen. MIT/Apache generally permissive with notices and conditions; GPL/AGPL require careful combined-work/distribution and network-use review respectively; modified licenses require full text review; CC BY requires appropriate attribution and indication of changes. Check third-party voice datasets, speaker rights, weights, code and runtime independently. Record exact commit/model revision, release date, maintenance activity, SBOM, security advisories, license text, attribution, dependency obligations and permitted commercial use before approval. No copy or dependency installation in this pass.

## Reuse-first implementation shortlist (2026-12-04)
Repository metadata verified through GitHub on this date; all six projects unarchived. SPDX labels are metadata, not a complete pinned license/dependency audit.

| Candidate | Metadata license | Last push UTC | Proposed use |
|---|---|---|---|
| Dexie.js | Apache-2.0 | 2026-11-28 | Prefer for IndexedDB transactions and migrations instead of writing a database wrapper from scratch |
| vite-plugin-pwa | MIT | 2026-12-01 | Prefer for production PWA manifest, service-worker generation and update flow; verify no forced reload during live speech |
| Playwright | Apache-2.0 | 2026-12-04 | Prefer browser regression automation across Chromium, Firefox, WebKit; not a substitute for iOS hardware |
| axe-core | MPL-2.0 | 2026-12-03 | Prefer automated accessibility checks; preserve notices and review file-level license obligations |
| HeadTTS | MIT | 2026-12-02 | Local neural TTS experiment, conditional on separate voice/model and dependency licenses |
| Transformers.js | Apache-2.0 | 2026-12-03 | Shared browser model runtime candidate for speech/recognition; test device footprint and supported model architectures |

Selection policy: reuse mature maintained libraries where they meet requirements; prefer upstream fixes over private forks when practical. Pin releases and lockfiles, review exact LICENSE/NOTICE and transitive dependencies before integrating. Don't reproduce whole competitor applications or copy proprietary code/assets. Preserve Nooir-specific event ledger, fair speech scheduling, normalized adapters, accessible flows and explicit failure handling. System TTS remains the zero-download baseline. No package installed in this pass.
