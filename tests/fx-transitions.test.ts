import { describe, it, expect } from "vitest";
// @ts-expect-error Exact production worklet module, independent of browser globals.
import { FxCore } from "../public/worklets/fx-core.js";
const sr = 8000;
function render(core: any, input: Float32Array) {
  const out = new Float32Array(input.length),
    right = new Float32Array(input.length);
  for (let i = 0; i < input.length; i += 128)
    core.process(
      input.subarray(i, i + 128),
      input.subarray(i, i + 128),
      out.subarray(i, i + 128),
      right.subarray(i, i + 128),
    );
  return out;
}
const silence = (frames: number) => new Float32Array(frames);
const tone = (frames: number) =>
  Float32Array.from(
    { length: frames },
    (_, i) => Math.sin((i * 2 * Math.PI * 173.3) / sr) * 0.4,
  );
const energy = (data: Float32Array) => data.reduce((sum, x) => sum + x * x, 0);
const peak = (data: Float32Array) =>
  data.reduce((maximum, x) => Math.max(maximum, Math.abs(x)), 0);

describe("production FX state transitions", () => {
  it("captures ROLL when switching from another effect without disabling FX", () => {
    const fx = new FxCore(sr, "beat");
    fx.type = "ECHO";
    fx.enabled = true;
    fx.wet = 1;
    render(fx, tone(sr));
    fx.type = "ROLL";
    const out = render(fx, silence(sr / 2));
    expect(fx.freezeLength).toBe(sr / 4);
    expect(energy(out)).toBeGreaterThan(10);
    const distinct = new Set(
      Array.from(out.subarray(128, 512)).map((x) => Math.round(x * 1000)),
    );
    expect(distinct.size).toBeGreaterThan(30);
  });
  it("recaptures active roll on beat division, BPM and roll-type changes", () => {
    const fx = new FxCore(sr, "beat");
    render(fx, tone(sr));
    fx.type = "ROLL";
    fx.enabled = true;
    fx.wet = 1;
    render(fx, silence(128));
    expect(fx.freezeLength).toBe(2000);
    fx.beats = 1;
    render(fx, silence(128));
    expect(fx.freezeLength).toBe(4000);
    fx.bpm = 100;
    render(fx, silence(128));
    expect(fx.freezeLength).toBe(4800);
    fx.type = "TRIPLET ROLL";
    render(fx, silence(128));
    expect(fx.freezeLength).toBe(3200);
  });
  it("preserves a pending delay on bypass without sending subsequent dry input into its tail", () => {
    const fx = new FxCore(sr, "beat");
    fx.type = "DELAY";
    fx.enabled = true;
    fx.wet = 1;
    fx.mix = 1;
    const initial = silence(128);
    initial[0] = 0.8;
    render(fx, initial);
    fx.enabled = false;
    const incoming = silence(sr);
    incoming[1000] = 0.7;
    const out = render(fx, incoming);
    expect(out[2000 - 128]).toBeCloseTo(0.8, 5);
    expect(out[1000]).toBeGreaterThan(0.5);
    expect(Math.abs(out[2000 + 1000])).toBeLessThan(0.00001);
  });
  it("lets echo feedback decay after bypass rather than cutting it immediately", () => {
    const fx = new FxCore(sr, "beat");
    fx.type = "ECHO";
    fx.enabled = true;
    fx.wet = 1;
    fx.mix = 1;
    const initial = silence(128);
    initial[0] = 0.8;
    render(fx, initial);
    fx.enabled = false;
    const out = render(fx, silence(sr));
    expect(out[2000 - 128]).toBeCloseTo(0.8, 5);
    expect(out[4000 - 128]).toBeCloseTo(0.8 * 0.52, 5);
    expect(out[6000 - 128]).toBeCloseTo(0.8 * 0.52 * 0.52, 5);
  });
  it("all offered tail modes are audible, finite and release completely", () => {
    for (const type of [
      "DELAY",
      "ECHO",
      "PING PONG",
      "REVERB",
      "SPIRAL",
      "HELIX",
    ]) {
      const fx = new FxCore(sr, "beat");
      fx.type = type;
      fx.wet = 0.8;
      render(fx, tone(sr));
      fx.enabled = true;
      render(fx, tone(sr));
      fx.enabled = false;
      const tail = render(fx, silence(sr * 3));
      expect(energy(tail), type).toBeGreaterThan(0.001);
      expect(Array.from(tail).every(Number.isFinite), type).toBe(true);
      expect(fx.tailActive, type).toBe(false);
      expect(peak(tail.subarray(tail.length - 256)), type).toBeLessThan(0.0001);
    }
  });
  it("retains dry-only exact bypass before any effect is enabled", () => {
    const fx = new FxCore(sr, "beat");
    fx.type = "ECHO";
    const input = tone(sr);
    expect(render(fx, input)).toEqual(input);
  });
});
