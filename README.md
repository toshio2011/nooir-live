# Nooir Live

**Every interaction deserves to be heard.**

An accessibility-first, hands-free, multi-platform livestream companion. Nooir Live is intended to help creators hear and acknowledge their audiences without constantly looking at their screens, including blind and low-vision creators.

## Status

Planning and technical feasibility. No working LIVE integration, hosted application, or accessibility certification yet.

## Product principles

- Web-first, mobile-first progressive web app (PWA); iPhone and Android are equal priorities.
- TikTok LIVE first, with a platform-independent event engine for YouTube, Twitch, Kick and possible future connectors.
- Every eligible received comment, gift and follow must be accounted for; no automatic dropping because the speech queue is busy.
- Local-first speech, settings and history wherever practical.
- Accessible controls, spoken feedback and optional voice commands.
- Free personal use first; target zero recurring infrastructure cost, subject to provider limits. No billing or paid API dependencies without a deliberate decision.
- Native applications are out of initial scope; reconsider only after evidence of a critical web limitation.
- No compulsory OBS, desktop computer or second device; single-phone operation is an explicit feasibility goal, not a current guarantee.

## Planning documents

- [Product requirements and feature backlog](docs/PRODUCT.md)
- [Architecture, privacy and technical feasibility](docs/ARCHITECTURE.md)
- [Roadmap and acceptance testing](docs/ROADMAP.md)
- [Accessibility specification](docs/ACCESSIBILITY.md)
- [Contributor and agent instructions](AGENTS.md)

## Start here

Phase 0 must validate live connectivity, browser TTS, background playback, audio routing and microphone coexistence, particularly on iPhone Safari and Android Chrome. Use a simulated event source to develop and test the core without starting a livestream.

This repository is currently a design record, not an installable product. No license has been selected yet; dependency licenses and platform terms must be reviewed before distribution.
