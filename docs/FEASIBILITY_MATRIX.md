# Feasibility, risks and technical decisions
Status: research draft, no runtime or hardware results from this pass.

## Competitor comparison (documentation references; verification pending)
| Reference | Features to study | Unknowns |
|---|---|---|
| [TikFinity](https://tikfinity.zerody.one/) | TTS settings, alerts, triggers, desktop integrations | Queue policy, actual accessibility, mobile background |
| [Indofinity](https://indofinity.com/features) | Interaction center, analytics, goals, audience games | Current feature details/accessibility, independent verification |
| [TikTalk](https://ttlk.live/accessibility) | Accessible TikTok listening experience | Screen-reader workflow, queue guarantees, single-phone operation |
| Social Stream Ninja | Multi-platform TTS, overlays and local voice engines (upstream README reviewed) | Real mobile performance and usability |

Only design references; no proprietary assets or code. Verify feature availability directly and test with consent before competitive claims.

## Device capability matrix
| Feature | iPhone/iPad Safari/PWA | Android Chrome/PWA | Desktop |
|---|---|---|---|
| Foreground TTS | API candidate; H pending | API candidate; H pending | API candidate; runtime pending |
| Installable app/offline shell | Add to Home Screen; H pending | browser install menu; H pending | supported browsers; test |
| Screen reader | VoiceOver H pending | TalkBack H pending | NVDA/VoiceOver manual pending |
| Background speech/lock screen | U; suspension risk | U; OEM/battery restrictions | U; inactive tab tests |
| Cross-app floating controls | unsupported for arbitrary PWA overlays | unsupported for arbitrary PWA overlays | document PiP on supported browsers only |
| Media Session/wake lock/Bluetooth | detect; H pending | detect; H pending | detect and test |
| Voice commands during LIVE | U; mic coexistence risk | U; mic coexistence risk | U; permission/audio focus |
| Neural speech | WASM/WebGPU detection; benchmark | same | same |
| Push notifications | permission/support dependent; optional | same | same |

## Free infrastructure matrix
| Component | Candidate | Limits / action |
|---|---|---|
| Static PWA | GitHub Pages / Cloudflare Pages | static hosting only; verify terms/limits and HTTPS |
| CI | GitHub Actions | automated tests only, never a persistent LIVE server |
| Gateway | Render free Node | upstream docs reviewed in PHASE-0; cold starts, ephemeral disk, 750 hours/workspace, idle behavior; actual tests pending |
| Gateway | Cloudflare Workers | U: runtime compatibility, WebSockets, resource quotas, duration, state and permitted use |
| Gateway | local/self-host | requires reachable running host; fallback only, no mandatory computer |
| Browser | IndexedDB, Web Speech, WASM/WebGPU | quota/eviction, CPU/memory/battery; test |
| Voice packs | optional cached downloads | bandwidth, model licensing, integrity, cache storage; no paid providers |

No hosting or paid service provisioned. Verify current quotas/terms before use, no guarantee of continuous zero-cost infrastructure.

## Technical decision records (proposed)
ADR-01 Web-first PWA; equal iOS/Android; optional native only if a demonstrated critical limitation and approval.
ADR-02 Platform adapter boundary; simulator and documented permitted access before live connector selection. Compare TikLive, Tokio and original connector; no selection yet.
ADR-03 Durable event ledger + playback queue, separate provider interface; no silent dropping. Optional explicit filters/skip/clear are recorded as suppressed, never marked announced. Dedup stable delivery IDs, not identical independent comments by default. Long comments segmented, not silently truncated. Adaptive speed and backpressure, opt-in summaries do not replace unread events.
ADR-04 System TTS default; optional local neural/downloadable engines, later optional external provider. Fail over to supported local voice with notice; if none, retain queue. Provider selection should not require app fork.
ADR-05 Voice commands separated from event data and TTS. Explicit consent, push-to-talk first, no destructive command without confirmation, manual alternative. Never compromise host microphone.
ADR-06 Static UI and optional gateway; local data, authenticated relay, bounded server replay and explicit sequence gaps. No paid dependencies without approval.
ADR-07 Accessibility/security/test evidence every phase; independent journeys, no essential drag-only controls, no automatic live-region flood; real blind users early and before release.

## Architecture
```mermaid
flowchart TD
  P[Platform APIs / permitted adapters] --> G[Optional authenticated realtime gateway]
  S[Deterministic simulator] --> E[Normalize and persist events]
  G --> E
  E --> Q[Durable queue and event ledger]
  E --> A[Safe declarative action engine]
  Q --> T[Speech provider interface]
  T --> B[System voices]
  T --> N[Optional local neural voices]
  V[Consent-based command recognizer] --> C[Validated command dispatcher]
  C --> Q
  C --> A
  E --> H[Local history and analytics]
  Q --> U[Accessible PWA controls]
  A --> U
```

## Risk register
| Risk | Severity | Mitigation / blocker |
|---|---|---|
| Unofficial connector changes or denied access | High | permitted-use review, replaceable adapter, stop on denial, simulator |
| Free signer/host limits or IP refusal | High | measure, honest gaps, compare permitted hosting; no evasion |
| Browser suspension or audio focus | High | H tests, recover queue, second-device fallback |
| Microphone conflict | High | push-to-talk on separate device first; disable unsafe paths |
| Missing Malay voices | High | local neural benchmark, clear fallback |
| License incompatibility | High | pinned code/weight review before integration |
| Queue overload/storage eviction | High | durable ledger, backpressure, explicit errors/export; never silently drop |
| Screen-reader speech competition | High | manual user journeys, pause/status controls, restrained live regions |
| Chat/voice injection and privacy | High | plain text, no arbitrary code, command isolation, consent, authenticated relay |
| Neural runtime battery/memory | Medium | device-adaptive fallback, opt-in downloads and resource measurements |

## POC order and evidence
1. Connector source/terms/license review; authorized real event comparison with known test events; reconnect/backoff and gap accounting.
2. Synthetic realtime relay to PWA, sequence/ack/replay, separate client/server tests; hosting cold start and quotas.
3. Existing browser harness: foreground then background/lock/Bluetooth, compare audible speech to callbacks, actual streaming audio preserved; iOS and Android separately.
4. Independent VoiceOver/TalkBack/keyboard setup, playback, settings, reconnect and end session; invite blind users with consent.
5. Pin Yati/Michael and other candidate revisions; record license, downloads, cold/warm latency, RTF, memory/battery and Malay/English/rojak listener scores, offline; no model integration before license gate.
6. Four-hour personal-use infrastructure test, cost and quota review; no paid commitments.

Evidence levels: upstream documented, source reviewed, automated test, real hardware, unverified, blocked/unsupported. Record versions, date, fixture, expected/actual, reproducible logs, redacted results. No current runtime/real LIVE claims.

## Verified transport and hosted feasibility update — 5 December 2026
112/112 exact-source tests passed at `f9eb53e5` ([CI 47520169205](https://github.com/toshio2011/nooir-live/actions/runs/47520169205)). Native Chromium receipt-before-ACK, offline/reconnect, file-backed relay process termination and browser-to-server restart were verified using synthetic events. This closes the local transport experiment, not real LIVE or production-host gates. Free Render disk is ephemeral; SQLite-backed Cloudflare Durable Objects on Workers Free is a candidate for a bounded HTTPS synthetic pilot, not selected or provisioned production infrastructure. See [HOSTED_RELAY_GATE.md](HOSTED_RELAY_GATE.md) for current provider documentation, account-wide quota model, remaining auth/security/runtime and owner approval gates. Physical phone, actual authorized feed, voice/model licenses and benchmarks, four-hour cloud run and independent accessibility evidence remain pending.
