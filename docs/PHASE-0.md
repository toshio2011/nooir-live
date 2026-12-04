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
Added tests/browser-feasibility.test.mjs using Node's built-in test runner and a mocked DOM/speech API: explicit start and FIFO (including independent identical text), cancellation/stale callback, errors/retry, local voice/rate/volume, no local voice or synthesis, replay, manifest and offline shell static checks. GitHub Actions workflow added. Initial seven tests passed in GitHub Actions run [47303847144](https://github.com/toshio2011/nooir-live/actions/runs/47303847144) at revision 7d0c087afc53cb6519f36f8a1fc0a0d816ff1585. Tests are synthetic and static, not browser-engine, actual audible speech, PWA install/offline or hardware evidence. Run locally with `node --test tests/browser-feasibility.test.mjs`. Reuse shortlist added to UPSTREAM_REFERENCES.md. No third-party runtime packages added.

## Speech reliability refinement
Added optional adaptive rate (off by default), configurable maximum speed and pitch to the existing browser experiment. Terminal callbacks are invalidated after completion or failure so duplicate or stale events cannot remove another announcement. Added three synthetic regressions covering callback races, rate cap and return to baseline, and 600 independent simulated events. All ten synthetic browser tests passed at 8037e5b46eb0729944f6db85c0f626e1375b5033: [CI evidence](https://github.com/toshio2011/nooir-live/actions/runs/47304688101). Queue remains in memory; no production persistence, real-browser playback, or hardware claims. Full 10,000-event durability test remains a Phase 1 gate. No new external dependencies or fees.

## Isolated IndexedDB persistence experiment
Added experiments/persistence with Dexie 4.4.7 (runtime candidate) and fake-indexeddb 6.2.8 (test only). Reviewed exact release-tag package manifests and Apache-2.0 license texts; Dexie NOTICE also reviewed. Sources: https://github.com/dexie/Dexie.js/tree/v4.4.7 and https://github.com/dumbmatter/fakeIndexedDB/tree/v6.2.8 . Both manifests declare no runtime dependencies. Preserve upstream notices/licenses in future distributed builds; full installed dependency and security audit and committed lockfile pending. Direct versions pinned; initial CI uses npm install --ignore-scripts to bootstrap, not reproducible npm ci yet.

Ledger commits received events before claim, uses stable identity scoped by session, monotonic insertion sequence, transactional FIFO claims, conditional acknowledgment with attempt number, explicit retry and crash/reopen recovery. Seven test cases include concurrent duplicate reception, independent identical text, stale acknowledgment, separate sessions, invalid input and 1,000 synthetic events. CI job added. Both persistence and speech jobs passed at revision 56b1cb7a4e69e3b511ad1f2dd550c3478ab04d5d, [run 47306397133](https://github.com/toshio2011/nooir-live/actions/runs/47306397133): 7 persistence and 10 speech tests. This is not the deployed/browser-integrated queue: fake-indexeddb models the IndexedDB API in memory, so reopening is simulated within a process, not physical storage or a crash/refresh on real hardware. Multi-tab ownership/lease, durable browser storage, quota/error UI, retention, session identity, gift normalization, 10,000-event real browser stress and actual audio remain unverified. recover() requires exclusive playback ownership; no automatic cross-tab recovery in this experiment. No real audience data or external LIVE requests. No paid services.

## Browser-engine and accessibility validation experiment
Added experiments/persistence/browser.html: manual simulated receive, claim, acknowledge and interrupted-claim recovery using the same Dexie ledger with actual browser IndexedDB. No audio generated on this page; the speech page still has its original in-memory queue. Use a single tab only. Do not interpret manually marked completion as audible speech. Local loopback testing only; no public deployment.

Added experiments/browser-tests and a separate CI job with Playwright 1.65.2 and axe-core 4.14.1, pinned test-only versions. Reviewed tag manifests and top-level license texts: [Playwright](https://github.com/microsoft/playwright/tree/v1.65.2) Apache-2.0; [axe-core](https://github.com/dequelabs/axe-core/tree/v4.14.1) MPL-2.0. Installed lockfiles, complete notice and dependency/security audits still pending; retain upstream licenses, do not redistribute test tooling in product. Playwright depends on matching playwright-core. Browser binary licenses also require review before distribution (not bundled here).

Seven new browser test cases: mocked speech controls in real Chromium, Firefox and WebKit; native IndexedDB reload and interrupted-claim recovery in each engine; axe WCAG-tagged automated scan of both pages at mobile-sized viewport in Chromium. CI execution pending at authoring. No claim of real TTS audio, actual mobile Safari/Android, human screen-reader acceptance, physical device crash durability, PWA install/offline, or WCAG compliance. Full speech/ledger integration and playback ownership coordination remain open. No deployment, LIVE connection or payment.

## Durable playback controller experiment
Added experiments/persistence/playback.mjs with a provider-neutral drain controller over the existing Dexie ledger. Claims a committed event before invoking the speech provider; acknowledges only a successful provider completion callback, returns failed/aborted items to pending, stops on storage commit failure or stale claim conflict, and coalesces duplicate starts. Five new synthetic tests cover ordered drain, pause/retry, provider errors, storage acknowledgment failure/recovery, and immediate pause. The controller requires an exclusive session owner and an abort-aware provider; it does not implement cross-tab ownership, a continuous arrival subscription, actual browser speech, or automatic recovery. The browser pages remain separate. The caller must explicitly restart a drained queue when new events arrive. Browser autoplay and user activation behavior require real testing. CI for the new tests is pending; existing 17 synthetic tests passed previously; seven cross-browser/axe tests remain queued at this inspection. No new dependencies, LIVE requests or hosting introduced.

## Integrated listening demo
The preceding 29-case suite (including all three browser-engine jobs and automated accessibility scan) passed at 7ad9b11a11b6277613fc7972fc97cffcdbfaa1fa; [verified CI](https://github.com/toshio2011/nooir-live/actions/runs/47312956821).

Added experiments/persistence/integrated.html and integrated.mjs, reusing Dexie ledger and provider-neutral playback controller. A separate local database stores simulated English/Malay events; start/resume claims and speaks only stored events. Explicit start obtains an exclusive same-origin Web Lock for the whole recovery/drain, refuses a competing tab without recovering its claim, and releases after pause/drain. Unsupported Web Locks or speech synthesis disable playback; no unsafe fallback. [Web Locks API reference](https://developer.mozilla.org/en-US/docs/Web/API/Web_Locks_API). This coordinates only cooperating contexts sharing the origin/storage partition, not devices or separate installed app partitions. Interrupted claims replay when a new owner starts. Speech provider selects reported local voices; missing language stops rather than dropping the event; an explicit alternate local voice can be chosen. Speech error/abort/timeout returns the row to pending; timeout is 60 seconds for short demo samples. UI reports counts and storage errors, not a proof of audible playback. Start after new arrivals when drained; no continuous LIVE subscription or unattended restart. No real chat, credentials, mic, or network integration.

Added four browser test cases (three engines integrated reload/recovery with mocked speech; Chromium competing-tab ownership and pause handoff), and expanded the existing axe scan to include the integrated page. Total suite now 33 cases, pending execution at authoring. The original speech and storage pages remain intact; no new runtime dependencies. Web Locks and local speech activation, real audio, hardware accessibility, physical app suspension, installation and offline behavior still require manual verification. This demo is not publicly deployed or installable yet. Full 10,000-event test and remaining Phase 0 research gates open.
