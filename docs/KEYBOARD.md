# Keyboard and MIDI reference

Keyboard shortcuts are disabled while typing, holding Ctrl/Meta/Alt, or using a dialog. Repeated keydown events do not repeatedly toggle playback. Settings → Keyboard assigns and clears keys; duplicate assignments are rejected.

| Key                        | Default action                                                                |
| -------------------------- | ----------------------------------------------------------------------------- |
| Space                      | Deck A play/pause                                                             |
| L                          | Deck B play/pause                                                             |
| Q / P                      | Deck A / B return to cue and pause                                            |
| S / K                      | Deck A / B sync                                                               |
| E / I                      | Deck A / B toggle four-beat loop                                              |
| 1–4                        | Deck A hot cues A–D                                                           |
| 7–0                        | Deck B hot cues A–D                                                           |
| Shift + 1/2/3/4            | Load selected library track to A/B/C/D                                        |
| Escape                     | Emergency stop in the booth; closes deck preparation while inside that editor |
| Arrow keys on a knob/fader | Adjust that focused control                                                   |
| Shift + arrow keys         | Fine adjustment                                                               |
| Home / End on a knob/fader | Minimum / maximum                                                             |
| Double-click a knob/fader  | Reset to its default                                                          |

More deck, hot-cue and sampler actions can be assigned in Settings. Mouse cue holds provide momentary cue preview; default Q/P are return-to-cue actions.

MIDI Learn accepts note-on and control-change messages, with per-device/channel/controller identity. Continuous values normalize 0–127. Mappable controls include play, cue, sync, loops, tempo, EQ, color, faders, crossfader, Beat FX and 32 sampler pads. Note-off does not retrigger one-shots. Mappings persist locally and can be imported/exported as JSON. SysEx, motor feedback, vendor-specific jog encoders and certified controller profiles are not implemented; no universal hardware-mapping claim is made.
