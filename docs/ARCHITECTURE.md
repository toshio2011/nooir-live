# Architecture and feasibility

## Proposed components
TypeScript monorepo: apps/web (React PWA), services/live-gateway (Node.js), packages/core, connectors, speech, voice-commands, analytics, simulator, tests, docs. No native codebase initially.
Platform adapters normalize events into platform, session, event ID, timestamp, event type, actor, content and gift metadata. Track platform capability differences. Gateway relays events via authenticated session WebSocket; secrets remain server-side. Browser stores durable queue/settings/history in IndexedDB. Speech uses Web Speech API with capability detection and local voices preferred. Use a deterministic simulator in development.

## Queue contract
Persist before scheduling; states pending/speaking/announced/error/explicitly suppressed. Acknowledgment only on completion; crash during speech can result in replay, not a false exactly-once audio claim. Deduplicate stable event IDs, not merely identical text. Distinguish gift streak updates from independent gifts. Preserve queue after reconnect/reload; fair optional priority; no silent drops. Storage failures must be visible and spoken where possible. Upstream gaps must be reported: cannot guarantee delivery of events the platform never sends. Gateway should use bounded replay with sequence/ack and explicit gaps, not pretend ephemeral buffering is durable. Define backpressure, storage limits, retention and export; never silently mark lost items announced.

## Feasibility gates
- TikTok: unofficial connector and signing service; verify current terms, free limits, event support and reliability before choosing dependency. Do not collect TikTok passwords or bypass platform safeguards.
- YouTube/Twitch/Kick: prefer documented official APIs and appropriate scopes; verify quota and OAuth requirements.
- Hosting: GitHub source/CI and optional Pages static frontend; Pages cannot host Node gateway. Evaluate free Node/WebSocket hosting (e.g. Render), cold starts, idle shutdown, ephemeral storage, quotas and compatibility. Self-host fallback; do not incur costs without approval. Free tiers are not unlimited.
- Browser TTS: validate iOS Safari and installed PWA, Android Chrome/PWA, desktop; voice availability, Malay/English, rate, audio focus, suspension and Bluetooth. Local voices preferred; remote voice usage must be disclosed.
- Alternative audio-streaming TTS: experimental open-source engine generating playable audio; assess compute, bandwidth, latency, voice licenses and privacy. Never assume free hosting can sustain it.
- One-phone streaming: verify actual LIVE continues while opening app, listening, locking screen and switching apps. Browser cannot promise arbitrary mobile system overlays. Investigate Media Session and supported desktop PiP, not audio hacks.
- Voice recognition: local engine or browser API where available; assess language packs, microphone permission and concurrent capture. Don't compromise LIVE audio. Separate-device fallback.
- Audio routing: private/public/hybrid intent; test output routing and capture with each streaming setup. No promise of direct browser audio injection.

## Privacy and security
Local data by default; retention controls, export and delete. No audience messages or credentials in repo or diagnostic logs. No persistent microphone recording by default. Treat chat as untrusted plain text: escaping, length bounds, safe templates, no HTML/JS execution or command dispatch from chat. Voice command confirmation for destructive actions; test acoustic self-triggering. Restrict gateway access, rate limit, validate origins, use HTTPS/WSS, keep OAuth tokens and API secrets out of client builds. Review platform terms and dependency licenses before distribution. No license chosen yet.
