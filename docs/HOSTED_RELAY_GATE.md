# Hosted relay feasibility gate — 5 December 2026

Decision: **Cloudflare Workers + SQLite-backed Durable Objects is a candidate for a bounded, synthetic HTTPS relay pilot only.** No cloud account, resource, credential, deployment, or spend has been created. The actual TikTok adapter remains blocked pending documented authorized access; selecting storage is not selecting a connector.

## Existing evidence
- 112/112 exact-source regression passed at f9eb53e5fdcb76861e255a899b49be0fc0fe9e46: https://github.com/toshio2011/nooir-live/actions/runs/47520169205
- Native Chromium HTTP, IndexedDB receipt-before-ACK, bounded retries, offline recovery, SQLite spool clean restart and process termination, browser-to-relay restart; no physical phone, live provider, cloud or power-loss evidence.
- Static Pages is separate from the relay; the verified 99-case UI candidate is pinned for manual publishing.

## Current primary documentation
- Cloudflare [Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/), [Workers limits](https://developers.cloudflare.com/workers/platform/limits/), [Durable Objects pricing](https://developers.cloudflare.com/durable-objects/platform/pricing/) (updated 2026-11-13), [DO limits](https://developers.cloudflare.com/durable-objects/platform/limits/), reviewed 2026-12-05. Workers Free: 100,000 requests/day, 10 ms CPU per invocation. DO Free: SQLite backend only; 100,000 requests/day, 13,000 GB-s/day, 5 million rows read/day, 100,000 rows written/day, 5 GB account-wide stored data. Quotas shared at account level; free-limit failures are explicit errors. Recheck before deployment.
- [Render free hosting](https://render.com/docs/free): 15-minute idle spin-down and ephemeral disk, including local SQLite files. Do not deploy existing durable spool to that filesystem expecting persistence.
- GitHub Pages remains static only; GitHub Actions is for tests, not hosting. Local relay requires a computer and is only an engineering fallback.

## Conservative planning example (not measured usage)
For one four-hour session, poll every 2 s: 7,200 polls. At 0.25 eligible deliveries/s (3,600 deliveries) and pessimistically one request per admission and ACK per delivery, 14,400 combined requests (plus preflight, setup, retries). Budget two additional SQL cursor writes and one delete per admitted row, plus insert = 14,400 logical row writes; conservatively multiply by 2 for indexes/internal metadata = 28,800. Actual metering may differ. At 1 delivery/s, the same estimated write budget is 115,200 and fails the free quota even before other usage. Never claim free capacity for arbitrary audience volume. A 128 MB DO resident for four hours consumes approximately 1,843 GB-s (decimal memory accounting), below 13,000 for one session; actual billing depends on lifecycle. No keepalive loops. Require measured usage, a conservative account-wide allocation and an explicit overload/stop state.

## Pilot design gate
- Keep current local loopback harness untouched. Isolate cloud runtime from public static app, select Free plan explicitly, never upgrade automatically.
- One owner-approved synthetic session; short expiry; separate producer/consumer capability, not hardcoded in frontend, repository, URLs or logs. Exact HTTPS frontend origin; no wildcard CORS. Treat Origin as browser defense, not authentication. No account cookies, user identifiers, or real stream credentials.
- Per-session durable storage partition, monotonically ordered admitted sequence, bounded batch/size/capacity, transactional admission and acknowledgment, explicit unavailable replay after deletion; reject cursor advances beyond offered range. Do not acknowledge upstream until durable admission; do not mark speech complete on HTTP receipt.
- Explicit idle and max session durations; rate and daily admission ceilings; no unbounded retries, clear quota/storage errors, no silently skipped events. Revoke session and remove synthetic stored data on explicit owner-approved teardown. No automatically shared/anonymous relay.
- Separate cloud pilot implementation and CI must test actual target runtime locally; no automatic deployment workflow. Owner must review Free plan, provider conditions, data region/retention, resource names, no paid billing, and public attack surface before provisioning.
- Runtime acceptance: two independent sessions cannot access one another; wrong capability/origin, oversized frame, invalid batch, lost ACK, restart, quota exhaustion, expiry/revocation, deletion, and actual HTTPS phone access. Four-hour cloud run measure cold start, quotas and latency; no real LIVE without separate authorization and real-device evidence.

## Next actions
1. Prepare/test a bounded quota estimator from documented caps and the above assumptions, not a claim of service capacity.
2. Implement the synthetic cloud storage adapter only after explicit review of the runtime and trust boundary; do not deploy.
3. Owner publish the pinned 99-case UI and run phone checklist independently. Owner submit the prepared developer access inquiry. If no approved feed exists, do not substitute unofficial scraping or bypass.
