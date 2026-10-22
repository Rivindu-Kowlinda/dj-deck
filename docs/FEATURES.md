# Feature and acceptance checklist

Status is about functioning behavior, not the presence of a visual control. **Verified** means automated tests or an actual browser inspection cover the stated behavior. **Implemented** means real code exists but its complete hardware/browser behavior has not been exhaustively tested. **Partial** identifies boundaries. This 0.1 release does not complete every item in the master brief.

| Area                              | Status                            | Delivered behavior / boundary                                                                                                                                                              |
| --------------------------------- | --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Four independent decks            | Verified                          | Separate PCM transports and positions; all four mix simultaneously                                                                                                                         |
| Audio clock and lifecycle         | Verified                          | One lazily activated live context; worklet playback; sample-scheduled sync; explicit recovery                                                                                              |
| Play, pause, seeking, cue preview | Verified                          | Real transport, momentary cue, main cue and click-smoothed changes                                                                                                                         |
| Jog, reverse, nudge, slip         | Verified                          | Signed scratch rate and real position changes; slip resumes advancing timeline; mouse jog tested                                                                                           |
| Virtual tension, vinyl start/stop | Implemented                       | Jog sensitivity and sample-clock motor rate ramps; no physical motor simulation                                                                                                            |
| Tempo / Master Tempo / pitch      | Verified / partial                | Varispeed, WSOLA pitch preservation and independent pitch; artifacts possible at extreme settings                                                                                          |
| Hot cues                          | Verified                          | 16 stored; 8 visible per bank; editable labels/colors/positions; persistence after reload                                                                                                  |
| Loops and beat jump               | Verified                          | Manual/quantized loops, 1/32–64 beat range, loop resize/move, saved loops, slip roll                                                                                                       |
| Sync and beatgrid                 | Verified / partial                | Rate and phase sync, master changes, half/double BPM, grid offset and quantize subdivision; constant-tempo grid only                                                                       |
| Real waveforms                    | Verified                          | Actual cached amplitude/frequency-band peaks, overview/detail, zoom, seek, beat/bar/cue/loop markers                                                                                       |
| Stacked waveforms                 | Implemented                       | Independent clock-aligned moving views in Performance/Four Deck; no inferred phrase labels                                                                                                 |
| Four-channel routing              | Verified                          | Independent channels; source swaps avoid duplicate deck output                                                                                                                             |
| EQ and isolator                   | Verified                          | Native shelf/peaking EQ; complementary 3-band LR4 isolator; full-cut measured silence                                                                                                      |
| Channel fader and crossfader      | Verified                          | Actual gain, THRU/A/B assignment, equal-power/linear/sharp-cut/hamster; scheduled crossfade                                                                                                |
| Master and meters                 | Verified / partial                | Real separate L/R meters, gain/headroom/mono, compressor limiter; not a brickwall mastering limiter                                                                                        |
| Six Color FX                      | Verified / partial                | All six modify actual signal; original approximate DSP, not proprietary emulation                                                                                                          |
| Twelve Beat FX                    | Verified / partial                | All twelve modify signal; tempo timing, target routing, depth, tap/manual/auto BPM; delay capacity bounded at 8s                                                                           |
| FX tails                          | Verified                          | Existing wet signal decays on bypass without feeding new dry input; bounded tails and roll transitions tested                                                                              |
| Cue bus                           | Verified / hardware unverified    | Cue does not leak into master or recording; separate-device and split-mono implementations; physical devices require validation                                                            |
| Music import and metadata         | Verified                          | Multiple files, drop/load pathways, folder input, real metadata and decode errors                                                                                                          |
| Background analysis               | Verified / partial                | Worker waveform/BPM/key/grid/RMS estimates with confidence; no phrase detection, LUFS or variable-tempo anchors                                                                            |
| Persistent library                | Verified                          | Original blobs + cached analysis + preparation; reload, backup/restore and missing-audio relink tested                                                                                     |
| Library organization              | Verified / partial                | Search/history, sort, favorites, ratings, tags, queue, manual/smart playlists, harmonic helper, multi-selection, keyboard navigation, bulk preparation, virtual rows and persisted columns |
| Playlist file import              | Verified / partial                | M3U/M3U8/PLS resolve existing local audio, retain order and report unresolved/ambiguous/remote references; no remote fetch or source-path access                                           |
| Library gaps                      | Not implemented                   | Nested playlist folders, auto file deduplication, source-tag writing, multiple grid anchors, streaming huge audio and multiresolution waveform caches                                      |
| Layouts                           | Verified                          | Club, Performance, Four Deck, Library and Focus; no playback reset on switching; desktop/tablet/mobile overflow checked                                                                    |
| Sampler                           | Implemented + smoke tested        | 32 slots, banks, audio trim, gain, gate, one-shot/loop, beat-quantized scheduling, master/channel routing, saved assignments                                                               |
| Recording                         | Verified / partial                | Real post-master WAV, pause/resume, downloaded/locally retained takes; optional WebM; WAV memory limit about 22 minutes at 48k                                                             |
| MIDI                              | Implemented / hardware unverified | Learn, persistent per-device mapping, mapping import/export; no vendor jog protocol/LED feedback profiles                                                                                  |
| Keyboard                          | Verified / partial                | Working default shortcuts and editable conflict-checked mapping; editor smoke tested                                                                                                       |
| Microphone                        | Implemented / hardware unverified | Opt-in permission, device selection, level, capture cleanup, master/record routing; separate mic EQ/exclusion not implemented                                                              |
| Automix                           | Implemented / partial             | Explicit queue, A/B ownership guard, tempo match, scheduled crossfade, duration and curve; no phrase-aware musical judgment                                                                |
| Practice                          | Implemented                       | Optional unobtrusive basic guidance                                                                                                                                                        |
| Stems                             | Unsupported                       | No installed source-separation model; explicit capability disclosure, ordinary audio remains usable                                                                                        |
| Additional hardware               | Not implemented                   | Independent booth hardware bus, output-interface channel matrix, DVS, controller feedback                                                                                                  |
| Cross-browser qualification       | Partial                           | Real Chrome tests; capability fallback docs for Edge/Safari/Firefox; no claims those browsers were tested                                                                                  |

## Acceptance evidence

| Brief test            | Evidence                                                                                 |
| --------------------- | ---------------------------------------------------------------------------------------- |
| Import and analyze    | Real WAV fixtures, 10-file import, worker analysis tests                                 |
| Independent decks     | Four PCM cores and real-browser four-deck output/position checks                         |
| Crossfade             | Mathematical curve tests plus measured master attenuation                                |
| EQ                    | Measured bass attenuation and isolator full-cut silence                                  |
| Filter                | Production DSP high-frequency attenuation test                                           |
| Loops                 | Fractional/reverse DSP tests and real UI loop-boundary check                             |
| Hot cues              | UI creation and reload persistence; backup restoration                                   |
| Tempo                 | Actual output-frequency and transport-time tests                                         |
| Sync                  | Actual 128→120 BPM playback ratio and phase measurement                                  |
| Recording             | RIFF/PCM validation, recorded cue exclusion, pause duration, UI local save               |
| Persistence           | IndexedDB reload, original-audio decode, concurrent edits, backup/relink integration     |
| Extended operation    | Repeated transport load/unload unit check; no multi-hour qualification                   |
| Jog                   | Real browser pointer gesture changes worklet position; slip core tests                   |
| Cue                   | Zero cue-only samples in master WAV; physical output devices unverified                  |
| Browser compatibility | Chrome test suite and multi-resolution screenshots; other browsers documented unverified |

The shipped controls do not pretend to implement unsupported stems, commercial stretch quality, phrase detection or vendor hardware integration. Remaining work is explicitly listed above rather than marked complete.
