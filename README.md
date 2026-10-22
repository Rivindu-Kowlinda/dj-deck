# DECKROOM

A local-first, four-deck DJ workstation built with React, TypeScript, Vite, Web Audio and AudioWorklet. It plays and manipulates real uploaded audio; waveforms come from decoded PCM, meters read the signal, and recordings capture the post-mixer master.

This is an extensive working **0.1 release**, not a claim of commercial DJ-software parity or certification for unattended live performance. Read [the feature checklist](docs/FEATURES.md) for implemented, tested and unfinished requirements.

## Run

Requires Node.js 22.12+ and npm. From this directory:

```sh
npm install
npm run dev
```

Open the Local URL printed by Vite, normally `http://localhost:5173`. The development instance used during implementation runs at `http://localhost:5180` with `npm run dev -- --port 5180 --strictPort`.

```sh
npm run build       # strict TypeScript + production bundle in dist/
npm run preview     # serve the production build
npm run test        # deterministic DSP, analysis, storage-format tests
npm run test:e2e    # real Chrome UI / IndexedDB tests; starts port 5180 if needed
npm run test:audio  # real AudioWorklet signal measurements; requires port 5180
npm run test:production # production UI + downloaded PCM; preview on port 5181
```

Browser tests use installed Google Chrome through Playwright's `chrome` channel. To use Playwright's bundled Chromium, install it with `npx playwright install chromium` and remove `channel: 'chrome'` in the config and audio smoke launcher. No test downloads music or requires a user account. `npm run format` formats source and documentation.

Automated audio checks use the native silent output sink, rendering real DSP without requiring a functioning host sound card. They do not verify physical speakers or headphone devices. If the production app reports **CHECK OUTPUT**, its audio clock has stopped: inspect the system audio device and output settings.

## First session

1. The dismissible first-session dialog activates audio, selects two/four decks and imports music or original practice tracks. **Enable Audio** remains available in the header. Browser audio activation needs a user gesture.
2. Click **Load original demo tracks** for four locally synthesized originals, or **Import Music** for your own files. The adjacent arrow imports a folder. Nothing autoplays.
3. Use the library **LOAD TO A/B/C/D** controls, drag a row onto a deck, or drop audio files directly onto a deck.
4. Press the circular play buttons. Channel faders 1 and 2 begin open; channels 3 and 4 begin down. Raise them when using the extra decks.
5. Select a sync master, prepare beatgrids, and use **SYNC** for real tempo and phase alignment. Unknown BPM is shown as unknown; beat operations require a prepared BPM.
6. Use **CUE** to select pre-fader headphone sources. Configure a separate output device or split mono in Settings before expecting headphone sound.
7. **REC** opens post-master recording. Stop & Save retains the take in this browser and offers a download.

Playing-deck replacement protection is on by default. Pause before replacing a track, or change the preference. Switching Club, Performance, Four Deck, Library and Focus views preserves audio and mixer state. Focus a deck with its expand icon; the grid icon opens preparation.

## Controls

- Knobs: drag vertically; Shift gives fine adjustment; arrows work when focused; double-click resets.
- Faders: drag/click the slot; Shift gives fine adjustment; arrows adjust; Home/End go to end stops; double-click resets.
- Jog: drag angularly in **VINYL** for signed-speed scratching, or **CDJ** for temporary pitch bending. **JOG FEEL** changes sensitivity.
- CUE: while playing, return and pause at the main cue; while paused, hold to audition and release to return. **SET CUE** stores the current quantized position.
- Hot cues: click empty pads to save; click saved pads to trigger; Shift-click deletes; right-click edits. Bank A–H / I–P provides 16 stored cues.
- Loops: IN/OUT for manual boundaries; center beat-length button activates a beat loop; halve/double buttons span 1/32–64 beats. Shift-hold the beat button for a slip loop roll. Saved loops and grid edits are in preparation.
- Master Tempo uses actual WSOLA time stretching. Independent key shifting is available in preparation with Master Tempo enabled. Vinyl start/stop times are also adjustable there.
- Mixer source selection swaps assignments when the requested deck already occupies another channel, preventing accidental duplicate routing.
- Settings offers shelf/peaking EQ or full-kill complementary three-band isolator, headroom, mono master, limiter, microphone, routing, MIDI Learn and editable keyboard shortcuts.
- Sampler has two banks of 16 pads with trim points, gate/one-shot, loop, quantize, gain and routing. Assign imported library audio, or drag a library row to a pad. Banks persist locally.
- Automix is opt-in. It requires all decks paused before taking control of A/B and the crossfader. Select queue tracks, transition time and curve. Stop returns control without stopping the currently audible track.

## Storage and privacy

The app stores original audio blobs, metadata, cached analysis, cues, loops and playlists in IndexedDB. Settings, MIDI mappings and layout preferences are local. No audio is uploaded; the production app needs no backend for its audio or library.

Storage belongs to the **browser and origin**. Localhost, a hosted preview and another browser have separate libraries. Clearing browser data can remove the library. Export backups and keep original music. Audio-inclusive backup is bounded at 128 MB of original audio; metadata-only backup supports larger collections with relinking. The application reports missing audio and storage errors instead of claiming inaccessible files are retained.

WAV capture keeps PCM in memory and pauses at 512 MB (about 22 minutes at 48 kHz stereo); save and start another take, or use supported compressed WebM for longer sessions. Completed recordings are retained in a separate IndexedDB store. Never close a tab with an unsaved recording; a leave-page warning is installed while recording or playing.

## Architecture

```text
src/
  audio/           AudioContext owner, routing, recording, clock/math utilities
  library/         IndexedDB, metadata, analysis Worker, backups, original demos
  components/      Deck, mixer, waveforms, physical controls, library, tools/settings
  state/           External-store subscriptions, preferences, keyboard/MIDI mappings
  utils/           Formatting and downloads
public/worklets/   Independent transport, FX and post-master PCM processors
tests/            DSP / analysis tests and real browser integration tests
docs/             Routing, compatibility, feature status and full product brief
```

React never advances audio. Four independent worklets own fractional-sample playheads; scheduled commands use the shared audio clock. Canvas renders cached waveforms from observed transport positions. Analysis and WAV export use Workers. A single OfflineAudioContext decodes library audio; the live AudioContext is created lazily and reused.

Use a production build for a session. Editing engine source with Vite hot reload retires the old graph; a normal React render or layout switch does not.

## Documentation

- [Feature and acceptance checklist](docs/FEATURES.md)
- [Release verification and test limits](docs/VERIFICATION.md)
- [Audio architecture and routing](docs/AUDIO.md)
- [Library, analysis and persistence](docs/LIBRARY.md)
- [Browser compatibility](docs/COMPATIBILITY.md)
- [Keyboard shortcuts](docs/KEYBOARD.md)
- [Original product brief](docs/PRODUCT_BRIEF.md)

Visual and workflow references: [AlphaTheta CDJ-3000X](https://alphatheta.com/en/product/player/cdj-3000x/black/) and [Pioneer DJ DJM-A9](https://www.pioneerdj.com/en/product/dj-mixers/djm-a9/). Interface, code, branding and demo recordings are original. DECKROOM is not affiliated with those manufacturers, rekordbox or Serato.
