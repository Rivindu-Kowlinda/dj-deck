export const DEMO_TRACKS = [
  {
    id: "demo-after-hours-v1",
    title: "After Hours",
    bpm: 124,
    root: 45,
    genre: "Deep House",
    color: "#e7a54b",
  },
  {
    id: "demo-concrete-pulse-v1",
    title: "Concrete Pulse",
    bpm: 128,
    root: 38,
    genre: "Techno",
    color: "#85a9dc",
  },
  {
    id: "demo-blue-current-v1",
    title: "Blue Current",
    bpm: 120,
    root: 40,
    genre: "Melodic House",
    color: "#80b6ac",
  },
  {
    id: "demo-late-transit-v1",
    title: "Late Transit",
    bpm: 132,
    root: 42,
    genre: "Breaks",
    color: "#aa94cc",
  },
] as const;

/** Original deterministic synthesis. No commercial recordings or third-party samples. */
export function createDemoWav(index: number): ArrayBuffer {
  const preset = DEMO_TRACKS[index],
    sampleRate = 22050,
    beats = 128;
  const length = Math.ceil(((beats * 60) / preset.bpm) * sampleRate),
    buffer = new ArrayBuffer(44 + length * 4),
    view = new DataView(buffer);
  const text = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++)
      view.setUint8(offset + i, s.charCodeAt(i));
  };
  text(0, "RIFF");
  view.setUint32(4, buffer.byteLength - 8, true);
  text(8, "WAVE");
  text(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 2, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 4, true);
  view.setUint16(32, 4, true);
  view.setUint16(34, 16, true);
  text(36, "data");
  view.setUint32(40, length * 4, true);
  const beatLength = 60 / preset.bpm;
  let seed = 12345 + index * 117,
    phase = 0;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
    return ((seed >>> 0) / 4294967296) * 2 - 1;
  };
  for (let i = 0; i < length; i++) {
    const t = i / sampleRate,
      beat = t / beatLength,
      whole = Math.floor(beat),
      within = (beat - whole) * beatLength;
    const bar = Math.floor(whole / 4),
      phrase = Math.floor(bar / 4),
      section = Math.floor(beat / 32);
    const drop = section !== 2 || whole % 8 >= 4;
    const kick = drop
      ? Math.sin(
          2 * Math.PI * (46 * within + 10 * (1 - Math.exp(-within * 35))),
        ) *
        Math.exp(-within * 18) *
        0.62
      : 0;
    const eighth = beat * 2,
      hatTime = ((eighth - Math.floor(eighth)) * beatLength) / 2;
    const noise = random(),
      hat =
        noise * Math.exp(-hatTime * (Math.floor(eighth) % 2 ? 65 : 120)) * 0.1;
    const snare = whole % 2 ? noise * Math.exp(-within * 26) * 0.13 : 0;
    const notes = [0, 0, 7, 3, 0, 10, 7, 3],
      degree = notes[Math.floor(beat * 2) % 8] + (phrase % 4 === 2 ? 5 : 0);
    const frequency = 440 * 2 ** ((preset.root + degree - 69) / 12);
    phase += (2 * Math.PI * frequency) / sampleRate;
    const bassEnvelope =
      (1 - Math.exp(-hatTime * 250)) *
      Math.exp(-hatTime * 7) *
      (0.35 + 0.65 * (1 - Math.exp(-within * 15)));
    const bass =
      (Math.sin(phase) +
        Math.sin(phase * 2) * 0.22 +
        Math.sin(phase * 3) * 0.08) *
      bassEnvelope *
      0.2;
    const chordRoot = preset.root + 12 + [0, 5, 3, 7][phrase % 4];
    let chord = 0;
    for (const interval of [0, 3, 7, 10])
      chord += Math.sin(
        2 * Math.PI * 440 * 2 ** ((chordRoot + interval - 69) / 12) * t +
          0.4 * Math.sin(t * 1.3),
      );
    chord *=
      0.022 *
      (0.65 + 0.35 * Math.sin((2 * Math.PI * t) / (beatLength * 8))) *
      (1 - Math.exp(-within * 12));
    const fade = Math.min(1, t / 0.012, (length / sampleRate - t) / 0.025),
      output = Math.tanh((kick + hat + snare + bass + chord) * 1.05) * fade;
    const stereo = Math.sin(t * 2.3) * chord * 0.25;
    view.setInt16(
      44 + i * 4,
      Math.max(-32767, Math.min(32767, (output + stereo) * 32767)),
      true,
    );
    view.setInt16(
      46 + i * 4,
      Math.max(-32767, Math.min(32767, (output - stereo) * 32767)),
      true,
    );
  }
  return buffer;
}
