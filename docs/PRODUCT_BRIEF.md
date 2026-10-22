# ASTRA MASTER PROMPT — BUILD THE ULTIMATE WEB-BASED PROFESSIONAL DJ SYSTEM

## 1. YOUR MISSION

You are acting as an elite team of senior software engineers, professional audio DSP engineers, UI/UX designers, and experienced club DJs.

Build a complete, production-quality, professional DJ application that runs directly in a modern web browser.

**Working project name: DECKROOM**

The application must recreate the experience, control layout, mixing capabilities, and physical feel of a world-class professional DJ booth.

### Primary hardware references

- AlphaTheta CDJ-3000X professional media players.
- Pioneer DJ CDJ-3000, for the established club-standard interaction model.
- Pioneer DJ DJM-A9 professional four-channel mixer.
- Pioneer DJ DJM-V10, for advanced routing and effects inspiration.
- rekordbox Performance mode, for library management, track analysis, waveforms, cue management, and performance workflows.
- Serato DJ Pro, for advanced performance and scratching workflows.

Use official product images, manuals, and published demonstrations as references to understand the actual controls, dimensions, hierarchy, behaviour, and workflows.

Replicate the important hardware control placement and user experience as faithfully as practical, while creating original visual assets, branding, and application code. Do not copy protected logos or proprietary source code.

This is NOT a DJ-themed website.

This is NOT a static simulator.

This is NOT a Figma mock-up.

This must be a **real, fully interactive DJ application capable of mixing multiple uploaded audio tracks simultaneously**.

A user must be able to open the website, import music, load tracks onto independent decks, play and manipulate them, beatmatch, scratch, cue, loop, EQ, apply effects, mix multiple channels, monitor tracks, and record a full DJ set.

Every feature must have a real underlying implementation.

---

## 2. THE NON-NEGOTIABLE PRODUCT STANDARD

Treat this project as professional music software rather than a conventional web application.

The priorities, in order, are:

1. Audio correctness and stability.
2. Accurate and responsive physical controls.
3. Reliable multi-deck playback and mixing.
4. Professional DJ workflow.
5. Visual fidelity to real club equipment.
6. Performance and low latency.
7. Complete functionality and persistence.
8. Responsive, polished user experience.

A convincing-looking knob that does nothing is unacceptable.

A waveform that moves independently of the actual audio is unacceptable.

A crossfader that only changes the UI is unacceptable.

A SYNC button that changes the displayed BPM without changing playback is unacceptable.

A filter or EQ control must modify real audio.

The application must not contain decorative controls pretending to be implemented functionality.

The core DJ experience must work without a user account, cloud service, paid API, or external backend.

---

# 3. HARDWARE CONFIGURATION

Build a flexible professional DJ booth.

### Default configuration

- 2 fully featured CDJ-style decks visible.
- 4-channel DJM-A9-inspired central mixer.
- Expandable to 4 simultaneously active decks.
- Persistent music library and browser.
- Master audio controls.
- Independent cue monitoring controls.
- Beat FX and Sound Color FX.
- Recording controls.
- Sampler and performance tools.

### Four-deck configuration

Provide Deck A, Deck B, Deck C, and Deck D.

Each must be a genuinely independent audio playback system, not a visual copy sharing the same audio source.

Every deck must support separate:

- Track selection.
- Playback position.
- Play/pause.
- Cue points.
- Hot cues.
- Tempo.
- Pitch and key controls.
- Audio source.
- Waveform.
- Beatgrid.
- Loop state.
- Slip mode.
- Scratching.
- Performance controls.
- Sync state.
- Audio output routing.

Allow decks to be assigned flexibly to mixer channels 1–4.

A source selector on each channel must indicate which deck it receives. Avoid unintended simultaneous routing or duplicated output unless the user explicitly configures it.

Allow live switching between the two-deck and four-deck UI without restarting tracks or resetting mixer state.

All four decks must be able to play at once.

---

# 4. VISUAL DESIGN — REAL PROFESSIONAL DJ EQUIPMENT

This section is extremely important.

I do not want the stereotypical AI-generated software interface.

Avoid generic SaaS aesthetics, giant rounded cards, unnecessary gradients, random glowing borders, oversized controls, excessive glassmorphism, and decorative futuristic graphics.

The visual experience must resemble genuine professional DJ hardware.

## 4.1 General appearance

Imagine looking directly down at an expensive professional DJ setup inside a dark nightclub booth.

Use:

- Deep matte black equipment surfaces.
- Anodized aluminium and subtly brushed metal textures.
- Realistic circular jog wheels.
- Fine concentric jog-wheel detailing.
- Precisely proportioned knobs.
- Mechanical-style channel faders.
- Tactile illuminated buttons.
- Authentic-looking LED level meters.
- Accurate control grouping.
- Small professional hardware-style labels.
- Deeply inset waveform displays.
- Restrained accent lighting.
- Subtle shadows and physical depth.

Use equipment-inspired colors:

- Charcoal and black for the main chassis.
- Muted orange for cue and selected FX states.
- Green for active playback.
- Blue for secondary operational indicators.
- White and light grey for hardware labels.
- Green, amber, and red for signal meters.

Lighting must convey actual control states, rather than decoration.

The interface should feel technical, mechanical, precise, and expensive.

## 4.2 Rendering quality

Use high-quality SVG, CSS, Canvas, and other appropriate browser rendering technologies to build accurate controls.

Buttons must appear pressable.

Faders must appear to travel along physical slots.

Knobs must rotate within mechanically plausible angular limits.

Jog wheels must respond to drag velocity and rotation.

Touchscreen areas must display real data.

Audio level meters must animate according to actual signal levels.

Use smooth, subtle interaction animations, but never compromise audio timing for UI animations.

Do not create a fake 3D picture of a DJ controller with transparent HTML buttons placed on top.

Each piece of equipment must be constructed as an interactive, reusable UI system.

## 4.3 Layout modes

Implement these modes:

**CLUB MODE**

A hardware-faithful top-down layout with CDJ-style players on either side of the central mixer.

**PERFORMANCE MODE**

A compact but fully functional layout, emphasizing waveforms, mixer channels, cues, and quick access to effects.

**FOUR-DECK MODE**

All four decks accessible, with a four-channel mixer and synchronized waveform visualization.

**LIBRARY MODE**

Expanded track browser, analysis tools, playlists, and preparation workflow.

**FOCUS MODE**

Expand an individual deck to make precise beatgrid edits, cue points, loops, and track preparation easier.

Switching modes must preserve audio playback and the state of all controls.

## 4.4 Screen adaptability

This is a desktop-first professional audio application.

Target 1920×1080 and 1440×900 as primary layouts, while properly supporting common laptop resolutions including 1366×768.

Do not simply scale the entire interface until the controls become unreadable.

Use adaptive component arrangements, collapsible panels, equipment scaling controls, and resizable sections.

Support fullscreen mode.

Support browser zoom correctly.

Provide useful tablet layouts where practical.

Never allow critical controls to be hidden off-screen or overlap other equipment.

---

# 5. REAL AUDIO ENGINE — THE MOST IMPORTANT COMPONENT

Build a dedicated audio engine, clearly separated from React and the visual interface.

Use the modern Web Audio API and AudioWorklet for low-latency audio processing.

Use WebAssembly where suitable for computationally demanding DSP tasks.

Use an architecture with a shared audio clock, real audio routing, and independent deck processors.

The UI should observe the audio engine rather than controlling audio timing through React render cycles.

## 5.1 Independent deck processing

Each deck needs a real transport and playback engine.

Support:

- Loading and unloading audio.
- Play and pause.
- Precise seeking.
- Cue-point seeking.
- Variable playback speed.
- Jog-wheel nudging.
- Temporary reverse playback.
- Scratching.
- Loops.
- Hot-cue triggering.
- Slip mode.
- Time and position reporting.
- Sample-accurate or audio-clock-based scheduling where feasible.

Where audio features need custom DSP, implement them in an AudioWorklet or appropriate worker/WASM combination.

Do not base beat synchronisation on imprecise UI timers.

## 5.2 Playback rate and pitch

A DJ must be able to adjust track tempo.

Support selectable tempo ranges:

- ±6%
- ±10%
- ±16%
- Wide

Provide precise BPM and percentage readouts.

Implement Master Tempo / Key Lock, using genuine pitch-preserving time-stretching.

Changing playback speed with key lock enabled should attempt to preserve musical pitch.

When key lock is disabled, traditional varispeed behaviour should be available.

Use a proven DSP implementation or a properly engineered time-stretch algorithm. Do not simply rename ordinary playbackRate behaviour as Master Tempo.

If a particular advanced algorithm is unavailable in a browser, identify the limitation rather than simulating its effect.

## 5.3 Audio stability

Prevent:

- Clicks during ordinary transitions.
- Pops from abrupt gain changes.
- Clipping under normal gain staging.
- Duplicate audio source connections.
- Playback position drift.
- Increasing memory usage after repeated track changes.
- Audio interruption caused by ordinary UI re-renders.
- Unnecessary recreation of AudioContext.
- Race conditions during rapid loading and unloading.

Use gain ramps for state changes that need click-free transitions.

Handle audio autoplay restrictions with a clear first-use audio activation flow.

Provide audio recovery when the browser suspends or resumes the audio context.

---

# 6. COMPLETE CDJ DECK IMPLEMENTATION

Every deck must behave like an independent professional media player.

## 6.1 Main deck display

Include:

- Track title.
- Artist.
- Album artwork.
- Current BPM.
- Original BPM.
- Musical key.
- Track duration.
- Remaining time.
- Elapsed time.
- Tempo percentage.
- Playback state.
- Sync state.
- Quantize state.
- Master Tempo state.
- Beat position.
- Active loop length.
- Track artwork in the jog-wheel centre where enabled.

The data must update accurately.

## 6.2 Jog wheels

Create a large, realistic CDJ-style jog wheel.

Features:

- Smooth visual rotation.
- Accurate directional movement.
- Touch/drag interaction.
- Vinyl mode.
- CDJ-style nudge mode.
- Pitch bending.
- Scratching.
- Brake/start behaviour.
- Adjustable virtual jog tension.
- Adjustable vinyl start/stop time.
- Visual playback-position indicator.

The wheel must influence real playback.

A fast drag should produce different audio behaviour from a slow drag.

Scratching must operate on the audio playback position and direction, not merely animate the wheel.

Provide appropriate click/touch handling and prevent accidental page scrolling during jog interaction.

## 6.3 Transport controls

Implement:

- PLAY/PAUSE.
- CUE.
- Temporary cue preview.
- Return to cue.
- Set cue.
- Auto cue.
- Manual cue selection.
- Track search.
- Beat jump.
- Forward and reverse search.
- Reverse playback where DSP supports it.
- Slip reverse.
- Emergency stop.

Use predictable CDJ-style cue behaviour.

## 6.4 Hot cues

Support at least eight immediately visible hot cues per deck, with up to sixteen stored where supported by the interface.

Each cue must support:

- Assigning at the current position.
- Triggering playback from its position.
- Color assignment.
- Label editing.
- Deleting.
- Persistent storage.
- Accurate waveform markers.

Provide a professional hot-cue editor.

Hot cues must remain associated with the correct audio file when the library is reloaded.

## 6.5 Looping

Implement:

- Manual loop-in and loop-out.
- Automatic beat loops.
- Active loop display.
- Loop exit.
- Loop re-entry.
- Loop length increase/decrease.
- Loop move.
- Saved loops.
- Loop roll.
- Quantized loop activation.

Beat loop sizes must include:

1/32, 1/16, 1/8, 1/4, 1/2, 1, 2, 4, 8, 16, 32, and 64 beats where practical.

Loops must sound continuous and remain correctly synchronized to playback.

## 6.6 Beat jump

Provide beat jumping in both directions.

Jump sizes must include fractional and multiple beats.

Quantize jumping when appropriate.

Maintain correct playback and cue state after jumping.

## 6.7 Sync

Implement actual beat and phase synchronization.

Include:

- Tempo sync.
- Beat sync.
- Sync master selection.
- Master deck switching.
- Manual beatmatching.
- Quantize.
- Phase alignment.
- Half-time/double-time BPM correction.

Sync should correctly account for the beatgrid of each track.

Allow the DJ to override synchronization manually.

Do not make SYNC merely set two BPM labels to the same value.

---

# 7. PROFESSIONAL WAVEFORM SYSTEM

Recreate the highly detailed waveform displays associated with professional DJ software.

The waveforms are essential to the experience.

Implement:

- Full-track overview waveforms.
- Scrolling detailed waveforms.
- RGB waveform mode.
- Three-band frequency visualization.
- Beat markers.
- Bar markers.
- Cue markers.
- Loop markers.
- Phrase markers where analysis supports them.
- Playback-head indicators.
- Grid markers.
- Waveform zoom.
- Scrubbing.
- Seek by clicking.
- Accurate synchronized deck comparisons.

The waveform must represent the actual uploaded audio.

Do not use a generated decorative waveform or repeating animation.

The visual playback position must correspond to the current audio position.

## 7.1 Waveform rendering

Use Canvas or WebGL when justified.

Precompute waveform peaks on background workers.

Cache the peak data so repeated loading does not require analysis.

Support large music libraries without excessive memory usage.

Use appropriate downsampling, multiresolution peaks, and efficient rendering.

Maintain smooth animation under heavy playback.

## 7.2 Stacked waveform view

Create an optional multi-deck waveform comparison panel.

It must allow the DJ to visually align beats across decks.

The panel should be especially helpful in Performance Mode.

Indicate beat drift and phase relationships where reliable analysis data exists.

---

# 8. FOUR-CHANNEL DJM-A9-STYLE MIXER

Build a detailed central mixer modelled on the interaction architecture of a professional DJM-A9.

This should be one of the most visually accurate parts of the application.

## 8.1 Each mixer channel

Every channel requires:

- Deck/source selector.
- Input gain/trim.
- High EQ.
- Mid EQ.
- Low EQ.
- Sound Color FX control.
- Channel level meter.
- Channel fader.
- Headphone CUE button.
- Crossfader assignment selector.
- Channel number.
- Channel audio status.
- Optional channel mute.
- Level display.

Every control must modify actual audio or routing.

## 8.2 EQ

Implement genuine multi-band audio EQ.

Use appropriate cascaded audio filters or a higher-fidelity DSP equalizer.

Support:

- High-frequency adjustment.
- Mid-frequency adjustment.
- Low-frequency adjustment.
- EQ boost.
- EQ cut.
- Full-kill behaviour where configured.
- Smooth transitions when adjusting knobs.

Offer configurable EQ versus isolator behaviour.

Turning LOW fully down should audibly remove the corresponding bass frequencies according to the selected EQ model.

## 8.3 Channel faders

Provide realistic vertical channel faders.

Features:

- Mouse drag.
- Touch/trackpad interaction.
- Fine keyboard adjustment.
- Double-click reset where appropriate.
- Configurable fader curve.
- Correct gain control.
- Accurate fader position indication.

## 8.4 Crossfader

Implement an actual crossfader at the bottom of the mixer.

Include:

- Left assignment A.
- Right assignment B.
- THRU/Unassigned.
- Per-channel assignment.
- Configurable crossfader curve.
- Linear and equal-power mixing options.
- Sharp-cut scratch curve.
- Adjustable cut-in where practical.
- Crossfader reverse/hamster mode.

The crossfader must control the real audio signal according to the selected channel assignments.

A channel assigned THRU must not be inadvertently muted by the crossfader.

## 8.5 Master section

Provide:

- Master gain.
- Stereo master level meters.
- Peak indicators.
- Master limiter.
- Master clipping warning.
- Master audio output selection where supported.
- Mono/stereo configuration.
- Booth monitor level.
- Master output monitoring.
- Headroom management.

Display real signal levels from analyzers or audio metering processors, not random animations.

---

# 9. SOUND COLOR FX

Recreate the behaviour of professional per-channel Sound Color FX.

At minimum, provide:

- FILTER.
- DUB ECHO.
- SWEEP.
- NOISE.
- CRUSH.
- SPACE.

Each channel must have its own color/parameter control.

The effect selector should determine which Sound Color FX is active.

Effect behaviour must be audible and correctly routed.

Examples:

FILTER must sweep actual filter cutoff values.

DUB ECHO must introduce correctly timed echo.

NOISE must generate and filter an actual noise signal.

CRUSH must apply real bit-depth/sample-rate-style degradation.

SPACE must apply an appropriate spatial or reverberation effect.

Use proper dry/wet mixing and smoothing.

Effect bypass must not cause unnecessary audio interruption.

---

# 10. ADVANCED BEAT FX

Build a complete beat-synchronized effects module.

Include:

- DELAY.
- ECHO.
- PING PONG.
- REVERB.
- SPIRAL.
- FILTER.
- FLANGER.
- PHASER.
- TRANS.
- ROLL.
- TRIPLET ROLL.
- HELIX, using a genuine pitch/delay-based effect implementation.
- Additional creative FX where justified.

For every effect provide:

- Effect selection.
- Target channel routing.
- Beat-time selection.
- BPM source.
- Manual BPM.
- TAP BPM.
- Dry/wet control.
- Level/depth control.
- Enable/disable.
- Accurate effect status.
- Effect tail handling.

Selectable routing should include channels 1–4 and master where appropriate.

Provide beat intervals ranging from fractions of a beat to multiple bars, as relevant to each effect.

Use the audio clock and BPM data for synchronization.

FX should work while tracks are playing, without requiring playback interruption.

---

# 11. REAL HEADPHONE CUE AND MONITORING

Professional cueing is critical.

Implement:

- Per-channel PFL/cue monitoring.
- Master/cue mixing control.
- Headphone cue volume.
- Split cue mode.
- Multiple cue channel selection.
- Independent cue bus.
- Output device selection where browser support permits.

The cue bus must be separate from the master bus.

A DJ should be able to preview Deck B while Deck A is playing through the master.

Investigate AudioContext output routing and supported browser device-selection APIs.

If separate headphone output routing is available, implement it.

If unavailable, support a clearly identified compatible fallback such as appropriate split-output monitoring.

Never claim independent headphone cueing works through separate devices when the browser cannot provide it.

Include an Audio Settings panel that clearly identifies available routing capabilities.

---

# 12. TRACK UPLOADING AND COMPLETE MUSIC LIBRARY

The application must allow the user to bring their own music into the DJ system.

This must be extremely convenient.

## 12.1 Importing music

Support:

- Dragging audio files into the browser.
- Selecting individual audio files.
- Selecting multiple audio files.
- Importing folders where supported.
- Importing nested folders.
- Reimporting previously saved tracks.
- Restoring file references when possible.
- Importing playlists in supported formats.

Target common formats:

- MP3.
- WAV.
- FLAC.
- AAC/M4A.
- OGG.
- AIFF where the browser or a suitable decoder supports it.

Display clear messages for unsupported codecs.

Use genuine metadata extraction.

## 12.2 Track analysis

After importing tracks, analyze them in a background processing queue.

Extract or estimate:

- Title.
- Artist.
- Album.
- Duration.
- Artwork.
- BPM.
- Musical key.
- Waveform peaks.
- Beatgrid.
- Audio loudness.
- Optional energy indicators.

Use proven audio analysis algorithms and libraries where appropriate.

Analysis results must be editable.

Do not invent metadata or display arbitrary BPM values when analysis fails.

Expose confidence or analysis status when useful.

## 12.3 Library display

Provide a professional rekordbox-style music library.

Suggested columns:

- Artwork.
- Title.
- Artist.
- Album.
- BPM.
- Key.
- Duration.
- Genre.
- Rating.
- Color.
- Date Added.
- Play Count.
- Last Played.
- Comments.

Support:

- Search.
- Sorting.
- Filtering.
- Multi-selection.
- Keyboard navigation.
- Right-click context menus.
- Column resizing.
- Column reordering.
- Saved column preferences.
- Album artwork thumbnails.

Use virtualization for performance with large libraries.

## 12.4 Loading tracks onto decks

This must work in every practical way.

A user must be able to:

- Drag a track onto Deck A.
- Drag a track onto Deck B.
- Drag a track onto Deck C.
- Drag a track onto Deck D.
- Select a track and click LOAD A/B/C/D.
- Use keyboard shortcuts for loading.
- Load from playlists.
- Load from search results.
- Load from the preparation queue.
- Preview a track before loading.

The selected track must appear in the correct deck.

Its waveform, metadata, BPM, artwork, cues, and saved settings must load correctly.

Show clear drop targets.

Provide configurable protection against accidentally replacing a playing track.

Allow another deck to continue playback unaffected during track loading.

## 12.5 Music organization

Support:

- Playlists.
- Smart playlists.
- Folders.
- Tags.
- Favorites.
- Track ratings.
- Genre grouping.
- BPM ranges.
- Key ranges.
- Recently played.
- History.
- Preparation queue.
- Search history.
- Duplicate detection.
- Track relinking.

Allow drag-and-drop playlist editing.

Allow tracks to belong to multiple playlists without duplicating audio storage.

---

# 13. KEY DETECTION AND HARMONIC MIXING

Provide a professional harmonic mixing system.

Implement:

- Musical key estimation.
- Traditional musical notation.
- Camelot Wheel notation.
- Manual key override.
- Key compatibility suggestions.
- Key shifting where genuine DSP support exists.
- Harmonic mixing indicators.
- Key-aware sorting and filtering.

Create an optional interactive Camelot Wheel panel.

Clicking a key should filter suitable tracks from the user's existing library.

Suggestions must be derived from actual analysis data.

Do not invent songs or recommendations.

---

# 14. AUTOMATIC BEATGRID ANALYSIS

Build a beatgrid editor.

The user should be able to:

- View detected beats.
- View detected bars.
- Change detected BPM.
- Shift the grid.
- Set the first beat.
- Move grid anchors.
- Correct half-time/double-time detection.
- Adjust grid alignment.
- Reanalyze a track.
- Save the edited beatgrid.

Support varying tempo material to the degree supported by the analysis engine, with manual anchors where necessary.

Beatgrids must power loop quantization and synchronization.

---

# 15. ADVANCED PERFORMANCE FEATURES

## 15.1 Slip mode

Implement proper slip behaviour.

During an operation such as scratching or a loop roll, the underlying track timeline should continue advancing.

When the temporary operation ends, resume at the correct underlying position.

## 15.2 Quantize

Provide selectable quantization values.

Hot cues, loops, and relevant performance operations should snap to the expected beat position when quantize is active.

Quantize should not unexpectedly block ordinary transport controls.

## 15.3 Sampler

Build a multi-bank performance sampler.

Support at least 16 sample slots across configurable banks.

Users must be able to:

- Import audio samples.
- Assign them to pads.
- Trigger samples.
- Stop samples.
- Set pad volume.
- Set sample start/end.
- Loop samples.
- Choose one-shot or gate behaviour.
- Quantize triggering.
- Route sampler output.
- Save and reload banks.

Sampler playback must coexist with all four main decks.

## 15.4 Saved performance data

Persist per-track:

- Memory cues.
- Hot cues.
- Loops.
- Beatgrid edits.
- Color.
- Rating.
- Comments.
- Track analysis.
- User-selected key/BPM overrides.

---

# 16. REAL-TIME STEM SEPARATION

Provide an advanced stem separation module where technically feasible.

Target four independent components:

- Vocals.
- Drums.
- Bass.
- Other instruments.

Desired capabilities:

- Mute individual stems.
- Solo individual stems.
- Adjust stem levels.
- Stem-aware EQ.
- Stem-specific FX routing.
- Save stem analysis results.
- Performance pad control for stems.

This must use genuine source-separation processing.

Investigate WebGPU, WebAssembly, ONNX Runtime Web, and suitable licensed audio separation models.

The advanced implementation can process stems ahead of playback and cache results.

Do not pretend to separate vocals by simply changing EQ frequencies.

If a model cannot run reliably in a specific browser, provide a transparent capability warning and keep the ordinary deck fully functional.

If necessary, implement an explicitly optional local processing service, without making the core DJ application depend on it.

---

# 17. PROFESSIONAL RECORDING SYSTEM

A DJ must be able to record their entire live performance.

Implement:

- Start recording.
- Pause recording where supported.
- Stop recording.
- Recording duration.
- Recording status indicator.
- Recording input-level meters.
- File naming.
- Recording history.
- Local download.
- Recording format selection where supported.

Record the actual post-mixer master signal, including channel levels, EQ, crossfader, and applicable master effects.

Do not accidentally record headphone-only cue playback.

Support high-quality WAV export where feasible and additional browser-supported formats.

Provide safeguards against accidental loss of recordings.

Display recording state clearly.

Allow the user to continue performing while recording.

---

# 18. AUDIO SETTINGS AND HARDWARE INTEGRATION

Build a comprehensive settings panel.

## 18.1 Audio

- Master output device.
- Cue output device where supported.
- Audio sample rate where configurable.
- Audio buffer/latency information.
- Master volume.
- Limiter.
- Headroom.
- Audio performance statistics.
- Audio device connection status.

## 18.2 MIDI

Implement Web MIDI integration where supported.

Provide MIDI Learn.

Users should be able to map an external MIDI controller to:

- Play/pause.
- Cue.
- Jog controls where suitable.
- Tempo.
- EQ.
- Filters.
- Channel faders.
- Crossfader.
- FX parameters.
- Hot cues.
- Loops.
- Sampler pads.

Provide mapping import/export and persistent device profiles.

Show device and browser compatibility honestly.

## 18.3 Keyboard controls

Create a full keyboard shortcut editor.

Support customizable mappings and prevent accidental conflicts.

Provide a keyboard cheat sheet accessible from the interface.

## 18.4 Microphone

Where permissions and device APIs allow, support optional microphone input.

Provide:

- Microphone device selector.
- Mic gain.
- Mic mute.
- Mic EQ where practical.
- Master routing.
- Recording inclusion controls.

Never request microphone permission until the user enables the feature.

---

# 19. USER EXPERIENCE AND INTERACTIONS

The interface must feel natural to someone accustomed to professional DJ hardware.

## 19.1 Knobs

Knobs must:

- Rotate through a realistic angular range.
- Respond to mouse dragging.
- Respond to trackpad input.
- Support fine adjustment.
- Support reset to default.
- Display values on interaction.
- Have sensible minimum/maximum values.

Do not spin endlessly if the real control has a physical limit.

## 19.2 Buttons

Buttons need:

- Pressed states.
- Active states.
- Disabled states.
- Correct control-specific illumination.
- Keyboard interaction.
- Accessible labels.
- Optional tooltips.

## 19.3 Faders

Provide smooth drag behaviour.

Support fine adjustments and correct value mapping.

Do not cause accidental text selection or page scrolling during interaction.

## 19.4 UI feedback

Show relevant feedback for:

- Track loading.
- Audio analysis.
- Sync activation.
- Cue setting.
- Loop activation.
- FX activation.
- Recording.
- Device errors.
- Missing tracks.
- Unsupported formats.
- Storage limitations.

Avoid unnecessary toast notifications for every ordinary DJ action.

Use realistic hardware indicators wherever possible.

---

# 20. PERSISTENCE AND LOCAL-FIRST STORAGE

This application must feel like software installed on a computer, despite running in the browser.

Use IndexedDB for structured local application data and suitable local file/blob storage where practical.

Investigate the File System Access API when supported.

Persist:

- Track library.
- Playlists.
- Metadata.
- Analysis results.
- Waveform peak caches.
- Cue points.
- Loop data.
- Beatgrid edits.
- User settings.
- Mixer preferences.
- FX settings.
- MIDI mappings.
- Layout preferences.
- Recording metadata.

Audio file persistence must be explicit and reliable.

Where browser permissions or storage quotas prevent persistent file access, show a clear warning and provide a relinking or reimport workflow.

Do not claim a file has been permanently saved when only an in-memory object URL exists.

Implement backup/export and restore for the application library database and metadata.

Do not silently upload private user audio files to a server.

---

# 21. OPTIONAL LIVE PERFORMANCE FEATURES

Include a professional live-performance tools panel.

Features may include:

- Set timer.
- Current track.
- Next track.
- Played-track history.
- Track queue.
- BPM history.
- Master output monitoring.
- Recording status.
- Peak warnings.
- Browser/audio performance health.

Provide an optional transition-assist panel showing:

- BPM compatibility.
- Key compatibility.
- Beat phase.
- Estimated phrase positions.
- Suggested mix-in areas derived from actual track data.

This is an assistive analysis feature, not an automatic DJ pretending to have professional judgment.

The DJ must retain full manual control.

---

# 22. AUTOMIX AND PRACTICE MODE

Create an optional Automix mode.

This must be clearly separate from manual DJ performance.

Features:

- Queue tracks.
- Select transition duration.
- Set transition curve.
- Tempo-match where appropriate.
- Crossfade between tracks.
- Stop automix.
- Resume manual mixing.
- Prevent unintended interference with manually active decks.

Provide Practice Mode with optional hints about:

- Beatmatching.
- EQ transitions.
- Gain staging.
- Cueing.
- Crossfader position.
- Synchronization.

Practice Mode must be optional and unobtrusive.

---

# 23. AUDIO AND UI ARCHITECTURE

Use a maintainable, professional architecture.

Preferred technology:

- React.
- TypeScript with strict type checking.
- Vite.
- Web Audio API.
- AudioWorklet.
- WebAssembly for appropriate DSP.
- Canvas/WebGL for efficient waveforms.
- Web Workers for analysis.
- Zustand or another suitable state-management solution.
- IndexedDB, preferably with a robust typed persistence layer.
- CSS Modules, carefully structured CSS, or another maintainable styling system.
- Vitest for unit tests.
- Playwright for end-to-end tests.

You may choose better-supported alternatives where necessary, but explain significant architectural decisions in project documentation.

Avoid unnecessary frameworks and dependencies.

Do not introduce a backend for tasks that the browser can handle reliably.

Use an optional backend only for clearly identified features that genuinely require one.

## 23.1 Suggested project structure

Organize the source into distinct domains:

- app
- components
- equipment
- decks
- mixer
- audio-engine
- audio-worklets
- dsp
- waveforms
- analysis
- library
- storage
- effects
- sampler
- recording
- midi
- settings
- hooks
- state
- types
- workers
- tests

Maintain clear boundaries between:

1. Audio processing.
2. Playback transport.
3. Persistent application data.
4. UI state.
5. Hardware-style visual components.
6. Library management.

Do not implement the entire application inside a single giant React component.

## 23.2 Audio processing graph

Design an explicitly documented audio graph.

Each deck must feed a selectable mixer input.

Each mixer channel must contain an intentional, testable signal chain for:

- Input trim.
- EQ.
- Channel effects.
- Cue tap.
- Channel fader.
- Crossfader assignment.
- Main mixer summing.

The master must then pass through the configured master-processing chain and reach:

- Audio output.
- Master metering.
- Recording destination.

Keep the cue monitoring bus independent.

Allow effects to be inserted at the appropriate stages.

Pay particular attention to pre-fader and post-fader routing, feedback handling, and preventing accidental feedback loops.

## 23.3 Clock and synchronization

Use the shared audio engine clock as the authoritative timing reference.

All four decks must have reliable transport-position models.

Beat synchronization, quantization, and effect timing must derive from musical timing and audio-clock scheduling.

Do not use setInterval or React state changes as the authoritative beat clock.

## 23.4 React performance

Avoid rendering the entire application every time a waveform frame updates.

Use selective subscriptions, refs, and animation frame rendering appropriately.

Keep real-time audio processing separate from UI state rendering.

Heavy waveform analysis and DSP model execution must not block the primary interaction thread.

---

# 24. PERFORMANCE REQUIREMENTS

Optimize for an Apple Silicon Mac running a modern desktop browser, while also supporting capable Windows systems.

Target:

- Smooth UI animations.
- Responsive jog-wheel interaction.
- Four simultaneous audio tracks.
- Stable EQ and effects processing.
- Responsive library scrolling.
- Efficient waveform rendering.
- Background music analysis.
- Reasonable memory use.
- Minimal audio dropouts.

Use caching and worker processing where appropriate.

Implement resource cleanup when tracks are unloaded.

Avoid decoding every large audio file into memory simultaneously when a more efficient architecture is available.

Use measurable performance profiling rather than assuming the application is fast.

Do not invent fixed latency guarantees that cannot be demonstrated in a browser.

---

# 25. SECURITY AND PRIVACY

Treat imported audio files as untrusted input.

Implement:

- Safe file parsing.
- File validation.
- Memory-conscious decoding.
- Safe metadata rendering.
- No unsafe HTML injection from track metadata.
- No hardcoded credentials.
- No unnecessary external audio uploads.
- Proper microphone permissions.
- Appropriate Content Security Policy.
- Safe storage and deletion behaviour.
- Privacy-first design.

Document the browser permissions that are necessary.

The user's music collection must remain local unless they explicitly enable a properly implemented sync or upload feature.

---

# 26. FIRST-LAUNCH EXPERIENCE

Create a polished first-launch workflow.

Not a marketing landing page.

The user should land directly in the DJ application.

On first launch, provide a small professional setup dialogue that allows them to:

1. Activate the audio engine.
2. Check output compatibility.
3. Import music.
4. Choose a 2-deck or 4-deck workspace.
5. Start performing.

The setup dialogue must be dismissible.

Include an empty-state message explaining how to load tracks, without making the interface look unfinished.

Optionally provide small, original, procedurally generated demo audio loops to allow users to test the mixer without importing copyrighted music.

Do not silently use third-party copyrighted music as demo content.

---

# 27. WHAT MUST ACTUALLY WORK

The application must pass the following real usage scenarios.

### Test 1 — Import music

Import ten different audio tracks.

Confirm all tracks appear in the library with correct metadata or clearly marked unavailable fields.

Confirm waveforms and analysis results are generated.

### Test 2 — Load multiple decks

Load different tracks onto all four decks.

Confirm every deck maintains its own waveform, transport state, track metadata, and playback position.

### Test 3 — Simultaneous playback

Start two tracks at the same time.

Both must be audible when routed to the master with appropriate mixer levels.

The output must be a genuine mix of both audio sources.

### Test 4 — Crossfader

Assign one channel to A and another to B.

Move the crossfader.

Confirm the actual relative audio levels change according to the selected curve.

### Test 5 — EQ

Play a bass-heavy track.

Turn the LOW EQ down.

Confirm an actual reduction of bass energy in the output.

Repeat with MID and HIGH.

### Test 6 — Beatmatching

Load two tracks with different BPM values.

Use tempo sync.

Confirm their playback tempos match and their beat alignment follows the selected sync mode.

### Test 7 — Hot cues

Set multiple hot cues.

Trigger them.

Confirm the playback position changes accurately.

Reload the track and confirm the cues remain saved.

### Test 8 — Loops

Create a four-beat loop.

Confirm the same musical section repeats accurately.

Change the loop to eight beats.

Exit the loop and confirm normal playback resumes correctly.

### Test 9 — Effects

Enable a beat-synchronized echo on one channel.

Confirm it audibly affects only the intended signal.

Disable the effect and confirm the bypass/decay behaviour is correct.

### Test 10 — Live recording

Mix two tracks while adjusting EQ and effects.

Record the master output.

Stop recording and download the result.

Confirm the recording contains the actual mixed audio.

### Test 11 — Reload

Reload the browser.

Confirm playlists, cues, settings, and other saved metadata persist.

Confirm audio files are accessible or the user receives an accurate relinking prompt.

### Test 12 — Extended operation

Load, play, replace, and unload tracks repeatedly.

Confirm audio nodes are cleaned up correctly and memory use does not grow indefinitely.

### Test 13 — Jog interaction

Test nudge, vinyl mode, and scratching.

Confirm the audio behaviour follows the wheel interaction rather than just the animation.

### Test 14 — Cue monitoring

When a compatible output configuration is present, confirm cue audio remains independent from the master and does not leak into the main recording.

### Test 15 — Browser compatibility

Test or document behavior in current Chrome, Edge, Safari, and Firefox.

Where an API is unsupported, the application must explain the specific limitation without affecting unrelated core features.

---

# 28. DEVELOPMENT WORKFLOW — DO NOT STOP AT A PROTOTYPE

You must implement the actual project.

Follow this engineering sequence.

## Phase 1 — Foundation

Create the project, configure dependencies, and establish the architecture.

Implement the application shell, equipment components, design tokens, responsive workspace, and shared state.

## Phase 2 — Real audio

Implement the AudioContext lifecycle, independent deck engines, playback transport, loading, audio routing, and basic mixing.

Verify that two tracks can genuinely play together before proceeding.

## Phase 3 — Physical controls

Connect real UI controls to the engine.

Implement jog wheels, transport, EQ, mixer, faders, crossfader, and metering.

Verify audible effects.

## Phase 4 — Library

Implement local importing, metadata extraction, background analysis, playlists, saved track state, and waveform generation.

## Phase 5 — DJ performance

Implement cues, hot cues, loops, quantization, beatgrid editing, tempo controls, beatmatching, synchronization, and waveform comparison.

## Phase 6 — Effects and monitoring

Implement Sound Color FX, Beat FX, cue bus, headphone monitoring where supported, and configurable master routing.

## Phase 7 — Advanced features

Implement recording, sampler, MIDI mapping, key analysis, harmonic tools, Automix, and appropriate advanced DSP.

Implement genuine optional stem separation where supported.

## Phase 8 — Visual fidelity

Refine all equipment until it looks and feels like professional hardware.

Check proportions, component positions, button dimensions, typography, spacing, fader movement, jog behaviour, and LED states.

## Phase 9 — Performance

Profile the application.

Eliminate unnecessary renders, audio dropouts, memory leaks, and large-library bottlenecks.

## Phase 10 — Testing and finishing

Run automated tests.

Perform browser-based functional checks wherever tools permit.

Inspect the application at multiple viewport sizes.

Fix UI overflow, broken interactions, audio issues, and state bugs.

If browser automation is unavailable, run all other available checks and explicitly report what remains unverified. Do not claim successful visual testing without conducting it.

---

# 29. QUALITY CONTROL RULES

Follow these requirements throughout implementation.

1. Do not produce a static demo.
2. Do not use fake waveforms.
3. Do not use random VU-meter animations.
4. Do not create buttons without functionality.
5. Do not use placeholder audio behaviour.
6. Do not implement audio processing in the React rendering loop.
7. Do not sacrifice real functionality for visual effects.
8. Do not replace precise hardware controls with generic dashboard widgets.
9. Do not overuse gradients, rounded cards, or flashy effects.
10. Do not build an AI-themed interface.
11. Do not lose audio playback state when switching UI modes.
12. Do not silently disable features.
13. Do not misrepresent browser capabilities.
14. Do not depend on external paid APIs for core functionality.
15. Do not stop after implementing the first visually appealing screen.
16. Do not declare the project complete while required functionality remains missing.
17. Do not invent successful test results.
18. Do not use copyrighted branding or assets without authorization.

Whenever implementation choices conflict, prioritize a stable and functionally correct audio engine.

---

# 30. FINAL DELIVERY REQUIREMENTS

Deliver the complete source code and a working development environment.

Include:

- Full project structure.
- All application components.
- Complete audio engine.
- AudioWorklet processors.
- Relevant DSP modules.
- Library and persistence implementation.
- Mixer and deck components.
- Effects and recording modules.
- Tests.
- Configuration.
- README.
- Browser compatibility documentation.
- Audio-routing documentation.
- Keyboard shortcut reference.
- Clear instructions for running and building the project.

Use standard commands such as:

`npm install`

`npm run dev`

`npm run build`

`npm run test`

Ensure these commands are implemented and work.

Maintain a feature checklist distinguishing implemented, tested, partially supported, and unsupported features.

Do not mark a feature complete just because its visual controls exist.

When the project is ready, launch it in the available development environment and validate the most important workflows.

---

# 31. THE EXPERIENCE I EXPECT

When I open this web application, I want to feel as though I am standing in front of a professional DJ booth.

I should see two beautiful, realistic professional media players surrounding a detailed four-channel mixer.

I should be able to expand to four decks.

I should be able to drag my own audio tracks onto any deck.

Their real waveforms should immediately appear once loaded and analyzed.

I should be able to press PLAY and hear the music.

I should be able to load another track, preview it, adjust the tempo, align the beats, EQ the channels, manipulate the jog wheel, activate loops, trigger hot cues, and perform a transition.

The physical controls should move convincingly.

The LEDs should respond to actual states.

The meters should reflect the real signal.

The waveforms should track the audio accurately.

The mixer must actually mix.

The effects must actually affect sound.

The recording system must capture the performance.

Everything should be cohesive, accurate, responsive, and purposeful.

The visual quality should resemble high-end professional DJ hardware, while the underlying capabilities should approach the depth expected from serious DJ software.

**This is the standard: create a genuine browser-based professional DJ workstation, not just the appearance of one.**

Start implementing the application now.

Make sound engineering decisions independently, prioritize a fully working core, continue through the planned phases, and thoroughly test what you build.

Do not stop at planning, scaffolding, or showing a concept screen.

**Build the complete DJ system.**
