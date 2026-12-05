# Phase 0 — phone acceptance checklist

Use the tested static PWA artifact from the successful GitHub Actions run matching the source revision under test. Extract it and serve only the built directory via an approved HTTPS origin (or localhost for desktop). Opening index.html directly as a file or using a phone's ordinary LAN HTTP address is not a valid secure-context test. No public hosting is configured or authorized by this checklist. Do not add account credentials, real audience data or external scripts.

## Setup
Record device, OS version, browser/version, tab or home-screen app, test revision, available local voice languages, screen reader on/off and audio route. Use the built-in report generator; check for sensitive information before sharing. Reports are bounded to the latest 80 lifecycle/speech events in the current page lifetime and reset on reload; the queue persists separately. Generate/copy reports before refreshing. No telemetry or upload. Actual audible outcome is manual, not inferred from callbacks.

## Test cases
| ID | Task | Acceptance |
|---|---|---|
| M01 | Open on iPhone Safari / Android Chrome | Secure context, storage opens, Web Locks and local voice capabilities shown; unsupported features explicitly reported |
| M02 | Add six samples, start | Hear each in sequence (English and Malay where local voice available); if language missing, stop and retain event |
| M03 | Pause during speech, restart | Same unfinished event retried; no silent loss |
| M04 | Reload during speech, restart | Pending/claimed totals retained, unfinished event recovered |
| M05 | Adaptive rate and pitch | Off by default; opt-in rate rises with backlog within configured limits and returns to baseline |
| M06 | Open second tab, attempt start | Refuses while first tab holds lock; resumes after first pauses |
| M07 | Add to Home Screen and reopen | Record whether standalone and separate storage partition; do not assume Safari tab and app share database |
| M08 | Wait for cache ready, reopen, turn off network, reload | Shell loads, samples persist; actual local speech availability recorded |
| M09 | Switch apps, then lock for 30s/2m/5m | Record audible speech, callback state, queue changes and recovery; do not promise background operation |
| M10 | Connect Bluetooth speaker/earphones | Record audio routing and interruptions |
| M11 | VoiceOver/TalkBack, no sighted help | Navigate, add, select voice, start, pause, read counts, generate and copy report independently; note focus and announcement overlap |
| M12 | Large text/zoom and keyboard | No clipped controls, usable focus, no pointer-only actions |

Run M01–M12 on both iOS and Android, tab and standalone where supported. Report Pass/Fail/Unsupported/Not tested for each and include actual vs expected. Any speech callback without audible output is a failure of the audible test. No same-phone TikTok LIVE testing until authorized integration route and microphone coexistence plan are established.

## Hosting decision still needed
For phone testing, use an approved HTTPS static preview. GitHub Pages can be evaluated for a deliberately public simulator; private testing needs a suitable authenticated HTTPS host or local trusted setup. Do not publish from a draft branch or create paid resources without approval. Existing downloadable CI artifacts are not hosted web apps.

## Verified starting package
- Source `1f20754d2819a254c1da7382129f6ec14742ee08`, [42-test CI](https://github.com/toshio2011/nooir-live/actions/runs/47335075299), [static artifact 15839962915](https://github.com/toshio2011/nooir-live/actions/runs/47335075299/artifacts/15839962915). Compressed size 66250 bytes; digest `sha256:1dbbed1de53e415c52bfda48ced831410d66a87f0f74d92ec79c00e815e2ea3a`; expires 2026-12-11 12:33 UTC. Use the latest successful candidate, not an untested commit. Desktop smoke: extract ZIP to an empty folder, run `python3 -m http.server 8000 --bind 127.0.0.1` in that folder, open `http://localhost:8000/`. A phone cannot reach a desktop's localhost; a trusted HTTPS preview is needed. No phone-accessible URL yet.
- New language-specific sample buttons and explicit English/Malay local voice availability indicators are under test. If Malay is not reported, test English alone in a fresh browser context; a Malay item deliberately remains pending unless the user chooses a different local voice. No remote voice automatically selected.

## Manual GitHub Pages simulator preview
The verified 43-case candidate is source 21ce941e4e71c4fd4d2c5cf6a1316a7646c0b2d2, [CI run 47337300190](https://github.com/toshio2011/nooir-live/actions/runs/47337300190), [artifact 15841879663](https://github.com/toshio2011/nooir-live/actions/runs/47337300190/artifacts/15841879663), 66495 compressed bytes, SHA-256 5d7b2c366111967d917dcd5c0a53d33a6a7332cecb8bc2391577038005b2de95; expires 2026-12-11 12:47 UTC.

A manual-only publishing workflow was added directly to main in a1b6ac6f0843e128453d7769a380d2ac4b0965ae so GitHub can discover workflow_dispatch without merging the experimental PR. It pins the above tested artifact, checks source/run/job success, digest, exact static file allowlist and expiry, and separates read-only preparation from Pages deployment permissions. No push or pull-request trigger. No untested source rebuild, audience data, LIVE secrets or neural weights included. No deployment has run. Pages settings and dispatch are unavailable through the connected API.

For the owner, after explicitly choosing a public simulator preview:
1. Open repository Settings > Pages and select GitHub Actions as the publishing source. Check that no existing site would be replaced.
2. Open Actions > Publish verified simulator preview, choose main, type PUBLISH SIMULATOR, and click Run workflow. Complete any environment approval if configured.
3. Check that both prepare and deploy jobs succeed, then use the environment's actual page URL. Expected default URL is https://toshio2011.github.io/nooir-live/ but it is not verified live. Check HTTPS, module MIME, service worker scope, and mobile acceptance tests M01-M12.
4. If expired or verification fails, prepare a fresh successfully tested artifact and update the pinned references and digest; do not bypass safeguards. To withdraw the preview, use Pages settings to unpublish. Remove or disable the manual workflow when no longer needed.

Deployment workflow has been source-reviewed but not executed. Do not declare preview or mobile behavior verified until actual deployment and device testing pass. No paid services or official release.

## Updated phone-preview candidate — 5 December 2026
The manual publisher on main now pins the verified **90-test** build at 7c64ec9e5d04a153f7b464fe5095a93e5fea72c3 ([CI 47495109238](https://github.com/toshio2011/nooir-live/actions/runs/47495109238), [artifact 15922266089](https://github.com/toshio2011/nooir-live/actions/runs/47495109238/artifacts/15922266089), 79,874 compressed bytes, SHA-256 ea4f509cbdf3637e5f146e1e3c50b1f39edec81206c43f1033cb5e673854df30; expires 2026-12-12 07:40 UTC). All three job names and successful conclusions, artifact metadata and exact source were checked. Publisher update: main commit 7d9604cfc65b8f2006c3de41be91a463e25976be; exact allowlist now includes six additional runtime modules. Historical 43-case candidate above superseded for publication. The 93-case candidate was still running at selection; do not substitute it without reviewing its successful artifact. No dispatch or Pages settings action available through connected GitHub tools; no deployed URL confirmed. Owner can activate the manual workflow using the instructions above. Do not downgrade a database created by a newer app; use a fresh browser context for this preview.

### Additional phone cases (90-test candidate)
- M13: select Ordered LIVE simulation, receive, create gap, reload, replay and inspect counts; then select original samples and verify isolation.
- M14: start automatic collection, pause listening, confirm collection continues and pending rows accumulate; enable continuous listening and verify actual audible arrivals after idle.
- M15: inspect history and status filters without starting speech; run English/Malay typed commands and inspect status. English spoken feedback only in this candidate; later Malay feedback not included.
- M16: on a separate device, not in a real LIVE, pause playback and explicitly opt in to one local recognition test. Unsupported browsers or missing language packs must retain typed fallback. Confirm no automatic dispatch; cancel and check microphone indicator. Record actual outcomes, not just mocked tests.

### Final selected preview candidate
The 93-case bilingual feedback candidate completed successfully after the earlier update. Manual publisher on main now pins source 269fead806c37f452cee6834570dbd0ffb60d690, [CI 47495619567](https://github.com/toshio2011/nooir-live/actions/runs/47495619567), [artifact 15922261758](https://github.com/toshio2011/nooir-live/actions/runs/47495619567/artifacts/15922261758), 80411 compressed bytes, sha256:7e567aa43be06008d1e7b999c80810ecf567779ae5fee689e804557fa9b276a6, expires 2026-12-12T07:47:07Z. Publisher commit 416eee4573a36aa3f99e892d2cd6f804dd9e7775; same runtime asset allowlist. This supersedes the 90-case package above. M15 also includes explicitly selected Malay spoken responses (if matching local Malay voice is available). No publication executed, no actual device results; use the manual steps above.

## Public simulator deployment confirmed
[Publish workflow 47497808356](https://github.com/toshio2011/nooir-live/actions/runs/47497808356) completed successfully at main 416eee4573a36aa3f99e892d2cd6f804dd9e7775 on 2026-12-05 08:11 UTC. Exact pinned 93-case package preparation, checksum/allowlist, upload and deploy jobs passed. Deployment logs report environment URL https://toshio2011.github.io/nooir-live/ . Independent web retrieval was unavailable, so actual HTTP availability and device behavior are not independently verified. Use this URL for M01–M16, without real LIVE credentials or sessions. Published preview remains pinned; no new deployment requested.

## Second public preview candidate — verified redesigned dashboard
All three jobs passed on source 754a8435a4b5e6b3a564f4a40deac0127468fb3b ([99-test CI 47512395620](https://github.com/toshio2011/nooir-live/actions/runs/47512395620)). The offline route reload correction and recent feed passed. Main publisher commit 34eb93896a6de12924adbab54dbcab031389385c pins [artifact 15929471467](https://github.com/toshio2011/nooir-live/actions/runs/47512395620/artifacts/15929471467), 84,492 compressed bytes, SHA-256 7a00ed795a99ef4bdccb6534ebb7f22c056bfe51d6193d34cd886d6ba2d9ed53, expires 2026-12-12 11:04:41 UTC. No new runtime files, dependencies or schema changes compared to deployed 93-case package. Owner can rerun the existing manual publishing workflow on main, confirmation PUBLISH SIMULATOR; no Pages setup change expected, no new deployment dispatched by this session. After successful deployment, pause speech and close all existing preview tabs/home-screen instances before reopening to activate cached shell update; do not clear browser data simply to update. Verify M01–M16, including hash-route navigation offline and session continuity while switching views. Screenshot artifact 15929940341 was downloaded and mobile dark and desktop light inspected: narrow mobile navigation labels wrap mid-word; a follow-up layout correction is committed separately and unverified, not included in the pinned package. Current deployed build remains 93-case until a new publish succeeds.

### Final navigation-polish package (supersedes earlier 99-case pin)
Verified source bc8d3dfbd5dfec33cb8c9c42d513e5153ec9ef3e, [CI 47514169144](https://github.com/toshio2011/nooir-live/actions/runs/47514169144), [artifact 15930587670](https://github.com/toshio2011/nooir-live/actions/runs/47514169144/artifacts/15930587670), 84,593 bytes, SHA-256 f2199a65768def1cd54a24a6cd40512110b69242670fae5de07a2c76fd7b2eaa; expires 2026-12-12 11:24:42 UTC. Publisher main ba3cd120c110f64935f3cb97a5faf90b6c8082a5. Owner can run existing manual workflow; no additional setup or new deployment confirmed. This tested package includes Home navigation label and desktop dashboard columns.
