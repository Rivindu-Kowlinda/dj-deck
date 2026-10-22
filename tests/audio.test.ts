import { describe, it, expect } from "vitest";
import {
  crossfaderGain,
  encodeWav,
  quantizePosition,
  syncPosition,
} from "../src/audio/math";
// The same JS modules are imported by AudioWorklet in the browser.
// @ts-expect-error Worklet source deliberately has no DOM or TypeScript dependency.
import { TransportCore } from "../public/worklets/transport-core.js";
// @ts-expect-error Pure production AudioWorklet DSP.
import { FxCore } from "../public/worklets/fx-core.js";
const sr = 48000;
const sine = (frequency = 440, seconds = 2) =>
  Float32Array.from(
    { length: sr * seconds },
    (_, i) => Math.sin((2 * Math.PI * frequency * i) / sr) * 0.5,
  );
function run(core: any, length: number) {
  const l = new Float32Array(length),
    r = new Float32Array(length);
  for (let i = 0; i < length; i += 128)
    core.process(l.subarray(i, i + 128), r.subarray(i, i + 128));
  return l;
}
const rms = (data: Float32Array) =>
  Math.sqrt(data.reduce((sum, x) => sum + x * x, 0) / data.length);
function crossings(data: Float32Array) {
  const points: number[] = [];
  for (let i = 1; i < data.length; i++)
    if (data[i - 1] <= 0 && data[i] > 0)
      points.push(i - 1 - data[i - 1] / (data[i] - data[i - 1]));
  return ((points.length - 1) * sr) / (points[points.length - 1] - points[0]);
}
function fxRun(core: any, input: Float32Array) {
  const output = new Float32Array(input.length),
    r = new Float32Array(input.length);
  for (let i = 0; i < input.length; i += 128)
    core.process(
      input.subarray(i, i + 128),
      input.subarray(i, i + 128),
      output.subarray(i, i + 128),
      r.subarray(i, i + 128),
    );
  return output;
}

describe("audio-clock independent deck transports", () => {
  it("moves four independently loaded decks without sharing source data", () => {
    const decks = [0, 1, 2, 3].map(() => new TransportCore(sr));
    decks.forEach((d, i) => {
      d.load([sine(220 + i * 100)], sr);
      d.rate = 1 + i * 0.1;
      d.playing = true;
      run(d, 4800);
    });
    decks.forEach((d, i) =>
      expect(d.seconds()).toBeCloseTo(0.1 * (1 + i * 0.1), 8),
    );
  });
  it("vinyl motor start and brake follow a sample-clock speed ramp", () => {
    const core = new TransportCore(sr);
    core.load([sine(220, 4)], sr);
    core.startMotor(1);
    run(core, sr);
    expect(core.seconds()).toBeCloseTo(0.5, 3);
    expect(core.motor).toBeCloseTo(1, 6);
    core.stopMotor(1);
    run(core, sr + 128);
    expect(core.seconds()).toBeCloseTo(1, 3);
    expect(core.playing).toBe(false);
    expect(rms(run(core, 4800))).toBeLessThan(0.000001);
  });
  it("varispeed changes actual frequency", () => {
    const core = new TransportCore(sr);
    core.load([sine()], sr);
    core.keyLock = false;
    core.rate = 1.5;
    core.playing = true;
    const data = run(core, sr / 2);
    expect(crossings(data.subarray(4800))).toBeCloseTo(660, 0);
    expect(core.seconds()).toBeCloseTo(0.75, 8);
  });
  it("resamples a different source sample rate without changing musical pitch", () => {
    const core = new TransportCore(sr),
      sourceRate = 44100,
      data = Float32Array.from({ length: sourceRate * 2 }, (_, i) =>
        Math.sin((2 * Math.PI * 440 * i) / sourceRate),
      );
    core.load([data], sourceRate);
    core.playing = true;
    const out = run(core, sr / 2);
    expect(crossings(out.subarray(4800))).toBeCloseTo(440, 1);
    expect(core.seconds()).toBeCloseTo(0.5, 7);
  });
  it("preserves musical pitch during a genuine granular tempo change", () => {
    const core = new TransportCore(sr);
    core.load([sine()], sr);
    core.keyLock = true;
    core.rate = 1.25;
    core.playing = true;
    const data = run(core, sr);
    expect(Math.abs(crossings(data.subarray(4096)) - 440)).toBeLessThan(8);
    expect(core.seconds()).toBeCloseTo(1.25, 8);
    expect(rms(data)).toBeGreaterThan(0.1);
  });
  it("pitch shifts independently from transport speed when key lock is enabled", () => {
    const core = new TransportCore(sr);
    core.load([sine(220)], sr);
    core.keyLock = true;
    core.pitch = 12;
    core.playing = true;
    const data = run(core, sr);
    expect(Math.abs(crossings(data.subarray(4096)) - 440)).toBeLessThan(8);
    expect(core.seconds()).toBeCloseTo(1, 8);
  });
  it("wraps precise fractional loops in both directions", () => {
    const core = new TransportCore(sr);
    core.load([sine()], sr);
    core.keyLock = false;
    core.setLoop({ start: 0.1, end: 0.2, active: true });
    core.seek(0.15);
    core.playing = true;
    run(core, 4800);
    expect(core.seconds()).toBeCloseTo(0.15, 8);
    core.reverse = true;
    run(core, 7200);
    expect(core.seconds()).toBeCloseTo(0.1, 5);
  });
  it("slip scratching returns to the advancing hidden audio timeline", () => {
    const core = new TransportCore(sr);
    core.load([sine()], sr);
    core.playing = true;
    core.slip = true;
    core.seek(0.5);
    core.setScratch(true);
    core.scratchRate = -2;
    run(core, 4800);
    expect(core.seconds()).toBeCloseTo(0.3, 8);
    core.setScratch(false);
    expect(core.seconds()).toBeCloseTo(0.6, 8);
  });
  it("slip loop release restores the hidden continuous timeline", () => {
    const core = new TransportCore(sr);
    core.load([sine()], sr);
    core.playing = true;
    core.slip = true;
    core.seek(0.5);
    core.setLoop({ start: 0.5, end: 0.6, active: true });
    run(core, sr / 2);
    expect(core.seconds()).toBeCloseTo(0.5, 7);
    core.setLoop({ start: 0.5, end: 0.6, active: false });
    expect(core.seconds()).toBeCloseTo(1, 7);
  });
  it("reaches track end and produces finite silence after stopping", () => {
    const core = new TransportCore(sr);
    core.load([sine(440, 1)], sr);
    core.seek(0.99);
    core.playing = true;
    run(core, 4800);
    expect(core.playing).toBe(false);
    expect(rms(run(core, 4800))).toBeLessThan(0.000001);
  });
  it("retains source buffer length when unloading and replacing tracks", () => {
    const core = new TransportCore(sr);
    for (let i = 0; i < 30; i++) {
      core.load([sine(220, 1)], sr);
      core.playing = true;
      run(core, 128);
    }
    core.load([]);
    expect(core.channels).toHaveLength(0);
    expect(core.length).toBe(0);
    expect(core.grains).toHaveLength(0);
  });
});

describe("real mixer mathematics and beat-grid alignment", () => {
  it("has equal-power conservation and does not mute THRU channels", () => {
    for (let x = -1; x <= 1; x += 0.1) {
      const m = {
        crossfader: x,
        curve: "equal-power" as const,
        hamster: false,
      };
      expect(
        crossfaderGain(m, "A") ** 2 + crossfaderGain(m, "B") ** 2,
      ).toBeCloseTo(1, 10);
      expect(crossfaderGain(m, "THRU")).toBe(1);
    }
  });
  it("supports linear, scratch and hamster curves at both end stops", () => {
    for (const curve of ["linear", "scratch", "equal-power"] as const) {
      const m = { crossfader: -1, curve, hamster: false };
      expect(crossfaderGain(m, "A")).toBeCloseTo(1, 8);
      expect(crossfaderGain(m, "B")).toBeCloseTo(0, 8);
      expect(crossfaderGain({ ...m, hamster: true }, "A")).toBeCloseTo(0, 8);
    }
  });
  it("quantizes against the explicit grid offset", () => {
    expect(quantizePosition(1.1, 120, 0.2)).toBeCloseTo(1.2, 8);
    expect(quantizePosition(1.1, 120, 0.2, 0.25)).toBeCloseTo(1.075, 8);
  });
  it("aligns phase despite different original tempos and beat-grid offsets", () => {
    const result = syncPosition(10, 100, 0.1, 5.2, 120, 0.2);
    const phase = ((((result - 0.1) / (60 / 100)) % 1) + 1) % 1;
    expect(phase).toBeCloseTo(0, 7);
    const shifted = syncPosition(10, 100, 0.1, 5.325, 120, 0.2);
    expect(((((shifted - 0.1) / 0.6) % 1) + 1) % 1).toBeCloseTo(0.25, 7);
  });
});

describe("audible DSP effects", () => {
  it("has an exact neutral color bypass", () => {
    const core = new FxCore(sr, "color");
    core.amount = 0;
    const input = sine(440, 1),
      out = fxRun(core, input);
    expect(out).toEqual(input);
  });
  it("attenuates high-frequency input with a negative filter sweep", () => {
    const core = new FxCore(sr, "color");
    core.type = "FILTER";
    core.amount = -1;
    const input = sine(8000, 1),
      out = fxRun(core, input);
    expect(rms(out.subarray(4800))).toBeLessThan(rms(input) * 0.05);
  });
  it("creates a real delayed impulse at a tempo-derived sample offset", () => {
    const core = new FxCore(sr, "beat");
    core.type = "DELAY";
    core.enabled = true;
    core.wet = 1;
    core.mix = 1;
    core.bpm = 120;
    core.beats = 0.5;
    const input = new Float32Array(sr);
    input[100] = 0.8;
    const out = fxRun(core, input);
    expect(out[100]).toBeCloseTo(0, 6);
    expect(out[12100]).toBeCloseTo(0.8, 5);
  });
  it("every offered color and beat mode stays finite and changes actual signal", () => {
    for (const type of [
      "FILTER",
      "DUB ECHO",
      "SWEEP",
      "NOISE",
      "CRUSH",
      "SPACE",
    ]) {
      const core = new FxCore(sr, "color");
      core.type = type;
      core.amount = 0.75;
      const input = sine(440, 1),
        out = fxRun(core, input);
      expect([...out].every(Number.isFinite), type).toBe(true);
      expect(
        out.some((v: number, i: number) => Math.abs(v - input[i]) > 0.005),
        type,
      ).toBe(true);
    }
    for (const type of [
      "DELAY",
      "ECHO",
      "PING PONG",
      "REVERB",
      "SPIRAL",
      "FILTER",
      "FLANGER",
      "PHASER",
      "TRANS",
      "ROLL",
      "TRIPLET ROLL",
      "HELIX",
    ]) {
      const core = new FxCore(sr, "beat");
      core.type = type;
      const input = sine(443.7, 1);
      fxRun(core, input);
      core.enabled = true;
      core.wet = 0.8;
      const out = fxRun(core, input);
      expect([...out].every(Number.isFinite), type).toBe(true);
      expect(
        out.some((v: number, i: number) => Math.abs(v - input[i]) > 0.005),
        type,
      ).toBe(true);
    }
  });
});

describe("actual stereo PCM recording export", () => {
  it("writes a valid RIFF/WAVE header, stereo order and bounded PCM16 samples", async () => {
    const blob = encodeWav(
        [
          {
            left: new Float32Array([0, 1, -1, 2]),
            right: new Float32Array([0.5, -0.5, 0, -2]),
          },
        ],
        48000,
      ),
      bytes = await blob.arrayBuffer(),
      view = new DataView(bytes);
    expect(new TextDecoder().decode(bytes.slice(0, 4))).toBe("RIFF");
    expect(view.getUint32(24, true)).toBe(48000);
    expect(view.getUint16(22, true)).toBe(2);
    expect(view.getUint32(40, true)).toBe(16);
    expect(view.getInt16(46, true)).toBe(16384);
    expect(view.getInt16(48, true)).toBe(32767);
    expect(view.getInt16(52, true)).toBe(-32768);
    expect(view.getInt16(58, true)).toBe(-32768);
  });
});
