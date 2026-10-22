import type { MixerState, ChannelState } from "../types";
export const clamp = (value: number, min: number, max: number) =>
  Math.max(min, Math.min(max, Number.isFinite(value) ? value : min));
export const dbToGain = (db: number) => Math.pow(10, db / 20);
export function crossfaderGain(
  mixer: Pick<MixerState, "crossfader" | "curve" | "hamster">,
  assignment: ChannelState["assignment"],
) {
  if (assignment === "THRU") return 1;
  const x = (clamp(mixer.crossfader, -1, 1) * (mixer.hamster ? -1 : 1) + 1) / 2;
  if (mixer.curve === "linear") return assignment === "A" ? 1 - x : x;
  if (mixer.curve === "scratch")
    return assignment === "A" ? Math.min(1, (1 - x) * 24) : Math.min(1, x * 24);
  return assignment === "A"
    ? Math.cos((x * Math.PI) / 2)
    : Math.sin((x * Math.PI) / 2);
}
export function quantizePosition(
  position: number,
  bpm: number,
  offset: number,
  division = 1,
) {
  const beat = (60 / (bpm || 120)) * division;
  return Math.max(0, offset + Math.round((position - offset) / beat) * beat);
}
export function syncPosition(
  position: number,
  bpm: number,
  offset: number,
  masterPosition: number,
  masterBpm: number,
  masterOffset: number,
) {
  const beat = 60 / bpm,
    masterBeat = 60 / masterBpm;
  const phase = ((((masterPosition - masterOffset) / masterBeat) % 1) + 1) % 1;
  return Math.max(
    0,
    offset + (Math.round((position - offset) / beat - phase) + phase) * beat,
  );
}
export function encodeWav(
  chunks: { left: Float32Array; right: Float32Array }[],
  sampleRate: number,
): Blob {
  const frames = chunks.reduce((n, c) => n + c.left.length, 0),
    buffer = new ArrayBuffer(44 + frames * 4),
    v = new DataView(buffer);
  const write = (at: number, text: string) => {
    for (let i = 0; i < text.length; i++)
      v.setUint8(at + i, text.charCodeAt(i));
  };
  write(0, "RIFF");
  v.setUint32(4, 36 + frames * 4, true);
  write(8, "WAVE");
  write(12, "fmt ");
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 2, true);
  v.setUint32(24, sampleRate, true);
  v.setUint32(28, sampleRate * 4, true);
  v.setUint16(32, 4, true);
  v.setUint16(34, 16, true);
  write(36, "data");
  v.setUint32(40, frames * 4, true);
  let at = 44;
  for (const chunk of chunks)
    for (let i = 0; i < chunk.left.length; i++) {
      for (const value of [chunk.left[i], chunk.right[i]]) {
        v.setInt16(
          at,
          Math.round(clamp(value, -1, 1) * (value < 0 ? 32768 : 32767)),
          true,
        );
        at += 2;
      }
    }
  return new Blob([buffer], { type: "audio/wav" });
}
