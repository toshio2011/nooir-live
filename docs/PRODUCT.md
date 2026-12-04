# Product requirements and backlog
Status: proposed baseline, 2026-12-04. No features implemented yet.

## Vision
Every interaction deserves to be heard. An accessible, hands-free companion for everyday livestream creators, including blind and low-vision people. Audience members should feel acknowledged whether they comment, follow or send gifts.

## Scope
Web-first, mobile-first installable PWA. iPhone/iPad and Android are equally important; desktop browsers also supported. No native applications initially. TikTok first; YouTube, Twitch and Kick next, with Facebook/Instagram investigated only if supported access is available. Personal use first, no monetization, target RM0; no compulsory account or OBS.

## P0 listening
- Connect using public username where supported or official OAuth where required. Accessible guided connection and device capability check.
- All received eligible comments, gifts and follows enabled by default. No minimum gift value, VIP gate, automatic expiry or queue-size dropping. Other supported events configurable: shares, likes, joins, subscriptions, memberships, Super Chats, Bits, milestones and LIVE status. Like milestones can be aggregated if opted in.
- Durable FIFO queue; optional fair priority; stable identity deduplication, gift streak normalization, replay, reconnect, pending/error/announced counts, recovery, estimated delay. Pause speech without stopping collection; drain queue after LIVE ends.
- Voice selection, speed, pitch, volume, preview, adaptive speed with limits, pronunciation dictionary, nickname/username, event-specific voices, templates, emoji handling, notification sounds.
- Malay and English UI and speech, mixed-language testing, optional local language detection with manual override and fallback.
- Public/private/hybrid listening intent; routing depends on verified audio setup. Optional profanity and sensitive-content masking for public speech; retain original received event according to retention preferences.
- Simulator, searchable history, connection diagnostics, saved profiles, import/export, themes, adjustable text, wake lock where supported.

## PWA is a release requirement
- HTTPS, web app manifest, name, short name, icons (including maskable and Apple touch icons), standalone display, appropriate scope/start URL, service worker.
- Accessible install guidance: Safari Share > Add to Home Screen on iPhone/iPad; Chrome install menu on Android; supported desktop Chrome/Edge and Safari Add to Dock. Browser-specific detection and manual fallback; no fake universal install button.
- Installed experience must work without browser chrome on supported devices; normal browser remains fully functional.
- Offline app shell, settings, saved history and simulator; clearly announce offline state. LIVE needs internet. No caching of credentials or live API responses in service worker.
- Versioned caches and safe updates; don't force reload during LIVE or while speech is pending. Preserve queue and settings across updates; test storage isolation between browser and installed PWA, eviction and backup/export.
- Background audio, screen-off playback and microphone access are experiments, not guaranteed by installation.

## P1 voice assistant and controls
English/Malay fixed command grammar, configurable aliases, push-to-talk, optional wake word, spoken confirmation/help. Commands: pause/resume/sambung, repeat, faster/laju sikit, slower, volume, mute, status, pending, reconnect, last gift/comment, questions, statistics, soundboard. Explicit microphone consent; avoid self-triggering from TTS or audience text; confirm destructive actions. Separate-device commands first; same-phone microphone coexistence experimental. Never disrupt the creator microphone.
Compact in-page controls, desktop document PiP where supported, media controls, paired remote control; investigate mobile background audio. No promise of system-wide web overlays.

## P2 interaction center and engagement
Declarative triggers/conditions/actions, soundboard/custom audio, personal greetings, gift tracker/gallery, goals, leaderboards, voting/polls, giveaways, subathon timer, accessible visual alerts, chat/goal overlays, optional OBS/WebSocket integration. Analytics: session history, search, active viewers (observed only), top supporters, engagement timeline, spoken summary, CSV/JSON export.

## Later, only after core is stable
Simultaneous multi-platform streams, further connectors, donations, song requests, game controls, optional local translation/natural voices and plugins. No paid dependencies or commercial plans without approval. IndoFinity and TikFinity are feature references, not designs to copy; no unverified claims of parity.

## Expanded backlog reconciliation (Phase 0)
See UPSTREAM_REFERENCES.md and FEASIBILITY_MATRIX.md. Research optional local neural speech providers (Kecil-TTS Yati/Michael, Kokoro, KittenTTS Web and others), offline voice packs, browser/runtime/model license and resource tests. Keep provider-neutral interfaces potentially reusable by other Nooir projects without coupling repositories. Core speech must never require paid or unofficial remote TTS. Optional skip/clear/exclusions/spam filters/length limits are user-controlled, disabled by default for comments/gifts/follows; mark suppressed explicitly and retain history according to privacy settings. Duplicate delivery IDs are not the same as independent repeated comments. Prefer segmentation to silent truncation; no automatic summary/limit that drops unread events. Add quizzes, games, loyalty, moderation assistance, highlighting, viewer count/duration where exposed, push notifications and compact controls to later backlog, all capability-gated. No essential drag-only actions; feedback from blind creators early. No native apps until evidence and explicit approval. Free for personal use, eventual community access subject to sustainable infrastructure.
