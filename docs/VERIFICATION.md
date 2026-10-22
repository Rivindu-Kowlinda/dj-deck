# Release verification — 23 October 2026

This records checks performed on the local 0.1 release. It is not a certification of commercial DJ-software parity. The [feature checklist](FEATURES.md) distinguishes tested functions, implemented capabilities and remaining requirements.

## Automated checks

- Strict TypeScript and Vite production build.
- Vitest: 42 tests across five files, exercising production transport/FX DSP, WAV encoding, analysis, backup formats, playlist reference resolution and harmonic rules.
- Playwright: 18 Chrome browser scenarios covering the real UI, native AudioWorklet graph, original audio in IndexedDB, ten-file import/backup/relink, multi-selection and bulk edits, playlists/search history, cues/jog/loops, setup, recording, and responsive layouts.
- `test:audio`: real sample measurements for EQ attenuation, isolator full cut, independent stereo meters, cue exclusion, channel-specific FX, crossfader attenuation, four independent transports, tempo/phase sync, paused recording, scheduled crossfade and emergency mute.
- `test:production`: production HTML, bundled JavaScript, Workers and worklets under the shipped Content Security Policy. Loads two original tracks, plays both, adjusts EQ/crossfader, records, downloads a RIFF WAV, and confirms nonzero PCM. Collects browser runtime and CSP errors.
- npm dependency audit: zero reported vulnerabilities.

The final combined run passed all 42 unit tests and all 18 browser scenarios. Representative native-graph measurements from that run:

| Measurement                         | Result                                                 |
| ----------------------------------- | ------------------------------------------------------ |
| Bass fixture RMS, neutral / LOW cut | 0.044675 / 0.000335                                    |
| Isolator full-cut RMS               | 0                                                      |
| Cue-only master WAV peak            | 0 PCM units                                            |
| Crossfader closed-side RMS          | 2.68 × 10⁻¹⁸                                           |
| Stereo test L/R amplitude ratio     | 4:1                                                    |
| 128 BPM slave matched to 120 BPM    | Playback ratio 0.9375                                  |
| Observed sync phase difference      | 0.0000417 beat                                         |
| Paused/resumed WAV capture          | 105,004 bytes; 0.547 seconds at 48 kHz                 |
| Production UI recording download    | 157,228 bytes; PCM peak 5,813; zero runtime/CSP errors |

These are fixture-specific measurements, not general latency or quality guarantees.

## Failure-path coverage

Regression checks exercise a stopped audio-device clock and recovery; loop entry from outside the loop; impossible tempo ratios and reversed decks; emergency mute while a noise effect is still generating audio; three simultaneous recording-start requests; an injected WAV encoder failure followed by successful recovery of every captured frame; and a dropped stop acknowledgement followed by bounded recovery of received audio.

FX tests check that changing an enabled effect to ROLL actually captures audio, changing its division/BPM updates the captured length, bypass preserves the existing echo, new dry input does not enter the decaying feedback, and tails finish in a finite bounded time.

## Audio test environment

Installed desktop Google Chrome on macOS uses its **native silent output sink** in automation. The native graph still renders real audio; analyzer samples and WAV bytes are measured. No generated meter values, mocked audio buffers or substituted playback clocks are used to claim audio correctness.

The host's default physical output stalled during testing, even with a standalone native oscillator. The same oscillator advanced normally with the silent sink. Initial jog/measurement failures exposed this environmental condition; they were not removed by weakening assertions. The application now displays **CHECK OUTPUT** when a running context's clock stops. Production uses the normal or explicitly selected audio device, not the test sink.

## Visual checks

Screenshots and horizontal-overflow checks cover 1920×1080, 1440×900, 1366×768, 768×1024 and 390×844. Layout switches preserve running decks. The setup dialog fits a 1366×768 viewport and supports keyboard selection/dismissal. Representative images are in `docs/screenshots/`.

## Limits of this evidence

Physical speaker/headphone routing, MIDI hardware, microphone acoustics, subjective stretching quality, Safari/Firefox/Edge, storage eviction, battery/thermal behavior and multi-hour continuous performance were not qualified. WAV is memory-buffered and pauses at 512 MB PCM; WebM is available when the browser encoder supports it. The tests do not establish a fixed latency or dropout guarantee.

Unfinished functions include source-separated stems, variable-tempo grid anchors, phrase analysis, nested playlist folders, automatic file deduplication, independent booth hardware routing and vendor controller feedback. See the checklist for the complete boundaries.
