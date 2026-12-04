# Accessibility specification

Target WCAG 2.2 AA for web, not a claim of certification. Accessibility is core and free. Blind and low-vision users should be able to operate the service without sighted assistance.

## Interface
Semantic HTML, correctly labelled controls and landmarks, logical focus order, skip links, visible focus, keyboard operation, meaningful status text, adequate contrast and touch targets, scalable/reflowable text, reduced motion. Avoid color-only indicators and inaccessible custom widgets. Accessible text equivalents for charts and visual overlays. Dialog focus management and accessible errors. Use restrained live regions so incoming chat cannot flood screen readers; separate app speech from screen reader announcements, provide pause and configurable interruption.

## Independent user journeys
Install PWA or use browser; complete capability check; connect; hear status; start/pause/resume/replay speech; choose voice/speed/volume; inspect backlog; reconnect; use mini controls; configure rules; review history/statistics; use simulator; export/delete data; find help. All available without voice recognition, mouse or visual cues. Spoken confirmation and help for optional commands, accessible manual alternative for every command. Microphone permission optional and reversible.

## Manual test matrix
iPhone/iPad Safari and installed PWA with VoiceOver are first-class; Android Chrome/PWA with TalkBack; macOS Safari VoiceOver; Windows Chrome/Firefox with NVDA and supported alternatives. Keyboard only, text zoom/reflow, high contrast, reduced motion, Bluetooth audio. Include blind and low-vision volunteer testers with consent before broad accessibility claims. Automated axe/semantic tests in CI complement, not replace, manual testing.
Reference: https://www.w3.org/TR/WCAG22/
