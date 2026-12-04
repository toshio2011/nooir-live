# Local Malay voice feasibility — 2026-12-04

## Candidates, not approved runtime dependencies
- [Yati v0.5.0 pinned source](https://huggingface.co/Suarify/kecil-tts-yati-v0.5.0/tree/cdd7bee793d337ed9e3859545de5ddb794ca8578): female, about 8.47 MB quantized ONNX model, 24 kHz mono, Malay with English loanwords. Upstream JS directory ~644 kB including grapheme-to-phoneme resources; entry suaradee.js.
- [Michael v0.3.1 pinned source](https://huggingface.co/Suarify/kecil-tts-michael-v0.3.1/tree/87f55bb9086cbaf6f7f88d26d388cd07e112b9bc): male, about 8.46 MB model according to release notes (table also reports 8.47 MB), 24 kHz mono. More recent candidate than v0.2.1; upstream reports removal of timing clamp and postprocessing. Entry kecil-tts.js. Model card retains older limitations text, so validate exact export behavior.
- Both pinned model cards identify CC BY 4.0 for code and weights and CC BY-SA 4.0 for Wiktionary-derived lexicon files. Preserve attribution, license notices, modification notices and applicable lexicon share-alike; review full license and NOTICE, upstream training/voice rights and dependency terms before redistribution. No models, upstream code or dictionaries copied into repo. Reported model size excludes runtime, G2P, cache and peak memory.
- Source cards describe local inference through WASM/WebGPU and provide Python/browser code. Do not assume a generic Transformers.js pipeline supports this architecture just because the Hub displays a generated snippet. Inspect exact JS frontend and runtime compatibility before selecting the adapter. Browser demonstration Space not retrieved during this review.
- Quality limitations include mixed-language and numbers, especially English in Michael. Yati's reported quality score is higher than Michael v0.3.1 on upstream 80-sentence set, but not our independent result. No actual inference or listening test performed.

## Reusable benchmark
experiments/voices/models.json records pinned candidates. corpus.json has 18 original simulated audience phrases (8 Malay, 6 mixed, 4 English), including gifts, follows, slang, numbers, currency and times. benchmark.mjs measures provider loading and complete-waveform real-time factor (lower than 1 is faster than audio duration), checks finite waveform and records per-item failures without omitting them. Three tests use an artificial waveform provider only. No runtime adapter, remote inference, model download, playback or actual model benchmark yet.

## Next validation
1. Review pinned JS, LICENSE/NOTICE and dependency versions; verify precise model hashes and download bytes. Reuse upstream Malay G2P and local runtime only after licensing review, not rewrite pronunciation rules.
2. Local adapter for each model, WASM first then supported WebGPU; explicit voice download and consent; no sending chat text to inference services. Browser worker isolation and abort-aware speech provider; keep system voice fallback.
3. Measure cold/warm load, complete waveform latency and RTF per phrase, time to first audible output separately, peak memory, cached offline reload, pause/cancellation and thermal/battery behavior. Record phone/browser/OS/backend/runtime and sample count. No universal speed claim from desktop CI.
4. Listening evaluation with native Malay speakers and blind creators: intelligibility, names/numbers/currency, code-switch, queue catch-up and screen-reader overlap. Log actual errors and prefer clarity over naturalness. Don't infer quality from generated waveform alone.
5. Mobile secure-context demo: use existing local PWA package through an approved HTTPS host or localhost; no deployment yet. Real install, lock/unlock, Bluetooth, app switching, accessibility and audible playback are separate gates.

Baseline system speech remains available without downloading model weights. No paid compute, account or hosting introduced.
