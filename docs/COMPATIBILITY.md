# Browser compatibility and validation

## Verified environment

Automated integration and measured-audio tests were run in installed desktop Google Chrome on macOS. The tests execute real AudioWorklet processors and inspect PCM/analyzer output. Screenshots and overflow checks cover 1920×1080, 1440×900, 1366×768, 768×1024 and 390×844. A narrow in-app browser was inspected visually. This does **not** establish subjective listening quality, physical controller compatibility or hours-long uninterrupted operation.

The final automated runs use Chrome's native silent audio sink so real DSP rendering is independent of the host sound card. The default physical sink stopped advancing during testing, including with a standalone oscillator. The application now detects a stalled clock and reports **CHECK OUTPUT**, rather than showing an online state indefinitely. Physical audible output still needs verification on the chosen device; no test substitutes invented audio for the native graph.

## Capability-based behavior

| Capability                                     | Chrome / Edge                                                           | Safari                                                           | Firefox                                                          |
| ---------------------------------------------- | ----------------------------------------------------------------------- | ---------------------------------------------------------------- | ---------------------------------------------------------------- |
| Web Audio and AudioWorklet                     | Chrome tested; Edge expected from API support                           | Capability checked, not tested here                              | Capability checked, not tested here                              |
| Audio gesture / resume                         | Required; explicit activate/recover button                              | Required; test on intended hardware                              | Required; test on intended hardware                              |
| IndexedDB original audio and local preparation | Chrome tested                                                           | Implemented; storage quota/eviction policy varies                | Implemented; storage quota/eviction policy varies                |
| Output selection                               | Check `AudioContext.setSinkId` and media-element `setSinkId` separately | Runtime capability report; use system output/split cue if absent | Runtime capability report; use system output/split cue if absent |
| Split mono monitoring                          | Real graph implemented; physical splitter not tested                    | Same graph when Web Audio available; not tested                  | Same graph when Web Audio available; not tested                  |
| WAV recording                                  | Real PCM verified in Chrome                                             | No MediaRecorder dependency; not tested here                     | No MediaRecorder dependency; not tested here                     |
| WebM/Opus recording                            | Only offered after MIME capability check                                | May be unavailable; WAV remains available                        | Offered only when supported; not tested                          |
| Web MIDI                                       | Runtime permission request; physical controller not tested              | Shows unavailable message if API absent                          | Shows unavailable message if API absent                          |
| Microphone                                     | Explicit opt-in permission only; hardware not tested                    | Runtime detection; not tested                                    | Runtime detection; not tested                                    |
| Folder input / fullscreen                      | Native feature support determines behavior                              | Native feature support determines behavior                       | Native feature support determines behavior                       |

APIs evolve; no browser-name hardcoding claims that an unsupported feature works. Audio output selection can also be blocked by embedding, permission policy or unavailable device permissions. Use localhost or HTTPS. Ordinary `file://` hosting is unsupported because module Workers and AudioWorklet need a secure served origin.

[AudioContext output routing](https://developer.mozilla.org/en-US/docs/Web/API/AudioContext/setSinkId), [media-element output routing](https://developer.mozilla.org/en-US/docs/Web/API/HTMLMediaElement/setSinkId), and [Chrome's output-selection explanation](https://developer.chrome.com/blog/audiocontext-setsinkid) describe the distinct device APIs used by the app.

## Audio formats

Metadata is parsed with `music-metadata`; actual playback requires successful `decodeAudioData`. MP3 and PCM WAV are the safest choices. FLAC, AAC/M4A, Ogg/Opus and AIFF depend on browser/codec/container support. A parseable filename or metadata tag does not imply successful audio decoding. Unsupported files produce an explicit error and do not disrupt an already playing deck.

## Stem separation investigation

No source-separation model is bundled, and the UI explicitly says stems are unavailable. Color EQ and RGB waveforms are not mislabeled as separation.

[ONNX Runtime Web](https://onnxruntime.ai/docs/tutorials/web/) provides WASM and GPU execution, but GPU execution supports only a subset of operators; a browser-deployable model must be profiled and validated. [Its WebGPU guide](https://onnxruntime.ai/docs/tutorials/web/ep-webgpu.html) describes the execution provider. [Demucs](https://github.com/facebookresearch/demucs/blob/main/README.md?plain=1) is a genuine four-source separation implementation with MIT-licensed code, distributed primarily as Python/PyTorch. Integrating a tested conversion, model download/cache, license verification, memory budgeting and source-aligned playback is unfinished. The core application remains functional without any of these dependencies.

## Not yet verified

Actual Safari/Firefox/Edge runs, physical separate-output listening, MIDI controllers, microphone feedback behavior, subjective WSOLA fidelity, battery/thermal performance, and multi-hour stability. Browser suspension, Bluetooth latency and device changes remain environmental factors. Automated passing tests are evidence of specific behaviors, not a professional reliability certification.
