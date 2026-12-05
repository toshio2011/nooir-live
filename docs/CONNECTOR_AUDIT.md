# Phase 0 — pinned connector audit (2026-12-04)

Status: repository metadata, selected source, license and documentation reviewed. No dependency installed, network connection to a LIVE stream, runtime benchmark, or permission clearance. This narrows research candidates, not an integration decision.

| Candidate | Pinned revision | Package at revision | Last repository push (UTC) | Top-level license |
|---|---|---|---|---|
| TikLive | [a290dd4](https://github.com/talkaboutdesign/tiklive/tree/a290dd420c71f36e0af9ac2394cb893436ec9daa) | tiklive 0.6.0 | 2026-10-30 | MIT text verified |
| Tokio Connector | [d0c65aa](https://github.com/tokio-app/connector/tree/d0c65aad248bddd5ee43eb7626b81ea8bddec0af) | @tokioapp/connector 0.2.2 | 2026-11-18 | MIT text verified |
| TikTok LIVE Connector | [58c8d5a](https://github.com/zerodytrash/TikTok-Live-Connector/tree/58c8d5a5806dc4fc6633458cf820be324fc527c6) | tiktok-live-connector 2.5.0 | 2026-11-11 | AGPL-3.0 text with additional sections 18–21 |

All unarchived at inspection. Package manifests are repository versions, not verification of registry availability or reproducible installation. Push date alone does not prove maintenance quality.

## TikLive
- [Library documentation](https://github.com/talkaboutdesign/tiklive/blob/a290dd420c71f36e0af9ac2394cb893436ec9daa/docs/user/library.md), [architecture](https://github.com/talkaboutdesign/tiklive/blob/a290dd420c71f36e0af9ac2394cb893436ec9daa/docs/ARCHITECTURE.md), [package manifest](https://github.com/talkaboutdesign/tiklive/blob/a290dd420c71f36e0af9ac2394cb893436ec9daa/packages/server/package.json), [license](https://github.com/talkaboutdesign/tiklive/blob/a290dd420c71f36e0af9ac2394cb893436ec9daa/LICENSE).
- MIT permits reuse subject to notice; dependency obligations still unknown. Effect 4 peer dependency and platform packages. Source monorepo uses Bun; validate supported Node version and package installation separately.
- Documented normalized events, typed lifecycle, gift streak metadata, fake/testing exports and direct core stream. Upstream claims no third-party signing or account login; unofficial access remains a permission risk.
- **Critical mismatch:** existing relay documents last-50-event replay (excluding likes/viewers), a 512-message sliding buffer per subscriber that can discard oldest events, and sequence numbers not sent on wire. Replay and live ordering can differ. Direct connector stream documents backpressure, but that is not durable storage or upstream completeness. Do not adopt existing relay as a no-loss queue. Evaluate only synthetic fixtures/adapter interface pending permission; own event ledger, gap accounting, acknowledgment and bounded replay required. Do not assume stable event IDs or exact-once playback without test.

## Tokio Connector
- [Package](https://github.com/tokio-app/connector/blob/d0c65aad248bddd5ee43eb7626b81ea8bddec0af/package.json), [connection source](https://github.com/tokio-app/connector/blob/d0c65aad248bddd5ee43eb7626b81ea8bddec0af/src/connection.ts), [signer source](https://github.com/tokio-app/connector/blob/d0c65aad248bddd5ee43eb7626b81ea8bddec0af/src/signer/euler.ts), [license](https://github.com/tokio-app/connector/blob/d0c65aad248bddd5ee43eb7626b81ea8bddec0af/LICENSE).
- MIT notice required; Node >=24, ws direct dependency. Default Euler signer; anonymous limits and API key support, rate-limit retry handling. Source explicitly avoids forwarding TikTok session cookies to default Euler signer. No account cookies in our design; custom signers must not be assumed equivalent.
- Source includes reconnect, cursor-based gap recovery attempt, deduplication and terminal error handling. Gap retrieval may fail; not a completeness guarantee. Separate local event ledger still required.
- Secondary candidate subject to service terms, actual quota and license/dependency review.

## Original TikTok LIVE Connector
- [License](https://github.com/zerodytrash/TikTok-Live-Connector/blob/58c8d5a5806dc4fc6633458cf820be324fc527c6/LICENSE), [manifest](https://github.com/zerodytrash/TikTok-Live-Connector/blob/58c8d5a5806dc4fc6633458cf820be324fc527c6/package.json), [signing documentation](https://github.com/zerodytrash/TikTok-Live-Connector/blob/58c8d5a5806dc4fc6633458cf820be324fc527c6/docs/src/content/docs/configuration/signing.md).
- Node >=20 in manifest; validate transitive engine constraints. Direct dependencies include provider SDK, protobuf packages, got, typed-emitter and ws. Default Euler provider; provider API key separate from account authentication.
- License includes additional permission conditions and hosted/SaaS exclusions in sections 18–21. Do not infer permissive hosted use from package SPDX or GitHub metadata; review entire text and combined-work obligations before integrating. Nooir Live license still undecided.
- Upstream Cloudflare hosting documentation pertains to the static documentation site, **not** proof the Node connector operates on Workers.
- Reference/comparison candidate, not default dependency.

## Permission gate
TikTok official developer products and guidelines reviewed: https://developers.tiktok.com/ and https://developers.tiktok.com/docs/en/our-guidelines-developer-guidelines ; https://www.tiktok.com/legal/page/global/tik-tok-developer-terms-of-service/en . No general public LIVE event feed identified in reviewed materials. Developer access requires applicable authorization. A third-party archived copy of rest-of-world consumer terms contains restrictions on automated collection; the current primary regional page https://www.tiktok.com/legal/page/row/terms-of-service/en could not be retrieved in this review. Do not treat open-source license, publicly viewable stream or creator permission as platform authorization. Confirm applicable current terms and authorized integration route before any real connection test. Never bypass restrictions, rotate identities/IPs to evade limits, or collect credentials. Use simulator and permitted test fixtures meanwhile. Official-access inquiry remains open; no live test or deployment in this pass.

## Next acceptance tests (synthetic first)
- Validate candidate install/lockfile, transitive licenses, security and engine support after review.
- Contract fixture test: distinct same-text comments, repeated delivery ID, gift cumulative updates, independent gifts, follow, unsupported event, reconnect gap, malformed payload.
- Relay overload: no false acknowledgment; explicit gap/error, bounded durable recovery, monotonic sequence and reconnect deduplication. Persist before playback; no silent drops.
- Authorized real event comparison only after platform permission gate: event types, quantities, reconnect gaps, service quotas, memory and latency. Free hosting remains unverified.
- In parallel: browser harness regression, local system voices, and Malay model size/license/benchmark work are independent of real connector access.

No candidate selected for production; no payment, credential, external service or code dependency introduced.

## Actual LIVE access checkpoint — 5 December 2026
Rechecked official TikTok [scopes reference](https://developers.tiktok.com/docs/en/tiktok-api-scopes), [app review FAQ](https://developers.tiktok.com/docs/en/getting-started-faq), [developer guidelines](https://developers.tiktok.com/docs/en/our-guidelines-developer-guidelines) and [developer terms](https://t.tiktok.com/legal/page/global/tik-tok-developer-terms-of-service/en). The LIVE scope smb.creator_data.read refers to daily statistics for authorized partner creators, not a documented real-time comment/gift/follow stream. General app review approval only grants approved products/scopes. Data Portability historical records are not a real-time event feed. No confirmed public real-time LIVE endpoint, partner entitlement, or authorized third-party feed for this project was found; the current regional consumer terms endpoint remains inaccessible. Do not conclude that a private partner program cannot exist. The permission blocker remains separate from technical connector capability.

### Developer support inquiry (draft, not submitted)
Nooir Live is a free, web-first accessibility companion for blind and low-vision livestream creators in Malaysia. With a creator's consent, we want to announce comments, gift streaks and new follows from their own LIVE session using on-device speech. We do not need publishing privileges, passwords, payment access, or access to unrelated accounts. Is there an approved LIVE event API, SDK, partner integration or authorized provider for real-time comments, gifts and follows? If so, what application process, scopes, supported regions, data retention rules, event identity/replay guarantees, rate limits and costs apply to a noncommercial personal-use pilot? Is there a sandbox or test event stream? We are prepared to follow platform terms and request only necessary access.

No support request sent, no developer account registered, no credentials used, no external LIVE connection initiated. Owner can submit the inquiry through the [developer portal](https://developers.tiktok.com/) support route. Keep TikTok first, avoid prematurely substituting another platform, and use the synthetic preview for device acceptance independently. Before deploying a gateway: confirm approved provider and contract; choose free runtime with verified quotas, authenticated session isolation, durable replay, privacy/retention and explicit gaps; compare known real interactions in a creator-authorized test. Do not keep adding optional features instead of resolving these gates.
