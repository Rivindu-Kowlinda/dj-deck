# Audio engine and signal routing

DECKROOM owns one Web Audio `AudioContext`, opened by the activation gesture or an explicit load. Playback, loops, reverse, scratch, time stretching and effect buffers run in AudioWorklet. React observes immutable engine snapshots; it does not advance transports. Waveform positions interpolate the most recent worklet report against `AudioContext.currentTime`. Reports arrive about 30 times per second; authoritative positions are fractional source samples in the worklet.

The application shell and mixer subscribe to a separate control snapshot that remains stable across position reports. Deck readouts subscribe to their own deck state, while waveforms and meters use Canvas animation frames. An independent health observer detects a running context whose clock stops and displays **CHECK OUTPUT** with recovery guidance; it never advances musical time itself.

## Signal graph

```text
Deck A/B/C/D independent stereo AudioWorklets
  → selectable channel input / trim
  → selectable shelf/peaking EQ OR complementary three-band LR4 isolator
  → independent Sound Color DSP
  → channel-target Beat FX DSP
  → channel meter and stereo splitter
    ├→ selected pre-fader CUE bus → cue/master blend → cue level → cue destination
    └→ squared channel fader → crossfader assignment gain
        → summing bus (−6 dB headroom)
        → master-target Beat FX DSP
        → master gain
        → compressor/limiter
        → master meter and independent L/R analyzers
        → pass-through recording worklet
          ├→ main output
          ├→ master audition tap into cue/master blend
          └→ MediaStream destination for optional WebM recording
```

Sampler voices can join a selected channel input or the master summing bus; explicitly enabled microphone input joins the summing bus before master FX. They are included in recording. Cue-only input never joins the summing bus and is not recorded. Source selection explicitly disconnects prior deck/channel edges before reconnecting; selecting a deck already used on another channel swaps the two source assignments to prevent accidental duplication.

Cue output is disabled initially. An explicitly selected headphone device uses a separate `MediaStreamAudioDestinationNode` and an audio element with `setSinkId()`. Split cue optionally downmixes master to the **left** hardware output and headphone cue to the **right**. Split cue changes only listening output; recorded master remains stereo. Use an appropriate splitter/interface and independently verify physical routing before performance. Browsers without output-device selection can use system master selection and split cue; there is no claim of hidden independent outputs on a single stereo device.

## Transport and musical timing

Every deck owns decoded PCM and an independent playhead. Stereo uses two original channels; mono is duplicated. Playback rate is real resampling. The original audio sample rate is accounted for when source and device rates differ. Pause and seek use short transitions, and loop boundaries use a short seam blend. The worklet loads private transferred copies so library buffers remain valid. A load token prevents late track acknowledgements from replacing newer loads.

Vinyl jog movement sets a signed read rate, producing audible forward/reverse scratching. Holding the wheel stationary stops its sound. Non-vinyl movement bends the transport temporarily. Slip scratching, slip reverse and slip loops restore the continuously advancing underlying timeline. Optional start/stop controls ramp the transport read speed on the sample clock, with varispeed pitch during the ramp. Hardware inertia, motor torque and physical platter feel are not simulated.

Quantize snaps against each track's BPM, explicit grid offset and selected subdivision. Unknown BPM stays unknown, and beat operations request preparation rather than using an invented tempo. Sync sets actual playback rate and schedules phase alignment on the shared audio clock, including commands falling inside a 128-frame render quantum. Master tempo changes update decks already in sync. Correct sync depends on correct manually adjustable beat grids; estimated BPM is not ground truth. Crossfade automation uses scheduled AudioParam curves; its timer only updates the visible fader.

## Key lock and pitch

Key lock uses real waveform-similarity overlap-add (WSOLA): 2,048-frame Hann grains, 512-frame hops, local waveform correlation and four overlapping grain windows. Tempo controls grain placement, while pitch controls reads within grains. The pitch control can transpose ±12 semitones independently of tempo. With key lock off the engine uses conventional varispeed. Vinyl scratching bypasses time stretching.

This is a lightweight browser implementation, **not** a licensed commercial elastic-audio algorithm. Wide tempo changes, dense percussion, phase-sensitive stereo material and large pitch shifts can produce phasiness or softened transients. Normal near-unity beatmatching is its intended range. The deterministic tests verify preserved sine-wave frequency at changed tempo and an independent octave shift; this does not establish transparent audio quality for every music genre.

## Mixer and effects

EQ mode uses a real cascaded shelf/peaking filter chain, with −48 dB cut to +12 dB boost. Isolator mode uses complementary fourth-order Linkwitz–Riley crossovers at 250 Hz and 2.5 kHz; the low path has an all-pass phase compensation stage. Each isolated band gain reaches zero at full cut. Switching models uses gain ramps. Neither mode claims a hardware-perfect DJM response. Faders have squared amplitude response. Crossfader curves are equal-power, linear or sharp-cut; THRU channels bypass the crossfader and hamster reverses its direction. Smooth AudioParam targets avoid abrupt ordinary control changes.

All offered Color FX modify audio: variable low/high-pass filter, feedback dub echo, moving band sweep, filtered noise, bit-depth/sample-rate reduction, and short multi-tap space. All offered Beat FX also run actual DSP: delay, echo, ping pong, reverb, spiral delay modulation, filter modulation, flanger, four-stage phaser, rhythmic trans gate, captured roll, triplet roll and modulated helix roll. Echo delays derive from BPM and beat division. Reverb is a lightweight multi-tap feedback network, not convolution. These are original approximate effects, not reverse-engineered proprietary hardware algorithms. Feedback and delay buffers are bounded (maximum eight seconds); very long requested timing values clamp to that capacity. Bypass restores dry audio while existing delay, echo, ping-pong, reverb and spiral tails decay without accepting new input. Delay-family tails are bounded at 16 seconds, reverb at 2.5 seconds, and HELIX fades its captured loop over 350 milliseconds. Changing an enabled roll type, division or BPM recaptures the appropriate loop length.

The master protection uses Web Audio's dynamics compressor at a −1 dB threshold and 20:1 ratio. It is not a true look-ahead brickwall limiter; very fast transients can overshoot, so proper gain staging still matters. The master meter shows actual output rather than an invented peak warning. Emergency stop ramps the master to silence, including lingering FX and noise; starting a deck or sampler restores the saved master level. A microphone is only requested after explicit activation, and disabling it stops capture tracks.

## Recording

The recorder copies real stereo samples after master FX, gain and limiting, before listening-only split cue. WAV is stereo PCM16 at the AudioContext sample rate. Pausing excludes paused frames. A dedicated worker encodes WAV to keep long exports off the UI thread. Optional WebM/Opus uses MediaRecorder only when `audio/webm;codecs=opus` is supported. Browser recording-format support is checked before starting.

WAV capture retains Float32 PCM chunks in memory until stop. At 512 MB captured PCM (roughly 22 minutes at 48 kHz stereo), recording pauses with an explicit error; the existing take can still be stopped and saved. This is a safety limit, not disk streaming. Export retains the original chunks until encoding succeeds, so a worker failure can be retried with **Stop & Save**. This temporarily uses extra memory during encoding. For longer uninterrupted sessions, WebM uses compressed chunks. Unexported in-memory capture is lost on tab closure; the application offers a leave-page safeguard while recording, and saves completed takes to a separate IndexedDB recording store. WAV output clamps samples to PCM16 range. There is no private audio upload.

Recorder messages carry a capture-session token, and concurrent start requests cannot create overlapping captures. Stop waits up to 1.5 seconds for the worklet acknowledgement. If the audio device has stalled, the app exports the blocks already received and explicitly warns that the final partial block may be missing. Encoder failures retain the stopped take for another export attempt.

## Verification and limits

`npm test` includes deterministic production DSP tests for independent clocks, varispeed, WSOLA pitch behavior, looping/reverse/slip, FX signal changes, feedback finiteness, mixer curves, phase alignment and WAV structure.

`DECKROOM_URL=http://localhost:5180 node tests/audio-browser.mjs` runs a real installed Chrome headless AudioWorklet smoke test. It measures actual master RMS, bass attenuation, cue isolation, crossfader attenuation, four active transports, scheduled phase sync, paused/resumed WAV capture and emergency silence. The tests inspect real audio samples; they do not rely on button appearance.

Automated Chrome tests use a native silent output (`sinkId: {type: "none"}`) while rendering the actual audio graph. The host's default physical output stalled during this session even for a standalone oscillator; the silent sink kept the native audio clock advancing. These tests establish DSP and internal routing behavior, not physical speaker or headphone output. The production app always uses the user's normal or explicitly selected audio device.

No fixed hardware latency is promised. The settings report sample rate, base latency and output latency when available. Bluetooth, OS buffers, device drivers, browser suspension and background throttling can affect performance. A browser application's successful automated tests do not certify it for uninterrupted club-critical use. Physical headphone routing, microphone acoustics and subjective stretch quality require listening on the intended hardware.
