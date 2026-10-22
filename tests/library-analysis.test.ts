import { describe, expect, it } from "vitest";
import { analyzePCM, estimateTempo } from "../src/library/analysis";
import { createDemoWav, DEMO_TRACKS } from "../src/library/demos";

describe("PCM library analysis", () => {
  it("derives 120 BPM from actual periodic low-frequency transients", () => {
    const sampleRate = 8000,
      samples = new Float32Array(sampleRate * 20);
    for (let i = 0; i < samples.length; i++) {
      const within = (i / sampleRate) % 0.5;
      samples[i] = Math.sin(within * Math.PI * 2 * 70) * Math.exp(-within * 35);
    }
    const analysis = analyzePCM(samples, sampleRate);
    expect(analysis.bpm).toBeCloseTo(120, 0);
    expect(analysis.bpmConfidence).toBeGreaterThan(0.8);
    expect(analysis.peaks.length).toBe(1600);
    expect(Math.max(...analysis.peaks)).toBeGreaterThan(0.7);
    expect(analysis.loudness).toBeGreaterThan(-25);
  });
  it("does not invent a tempo, key or nonzero waveform for silence", () => {
    const analysis = analyzePCM(new Float32Array(8000 * 8), 8000);
    expect(analysis.bpm).toBeNull();
    expect(analysis.key).toBeNull();
    expect(analysis.bpmConfidence).toBe(0);
    expect(analysis.keyConfidence).toBe(0);
    expect(analysis.peaks.every((v) => v === 0)).toBe(true);
    expect(analysis.loudness).toBe(-96);
  });
  it("separates bass and high-frequency energy in waveform bands", () => {
    const rate = 22050;
    const tone = (frequency: number) => {
      const samples = new Float32Array(rate * 3);
      for (let i = 0; i < samples.length; i++)
        samples[i] = Math.sin((2 * Math.PI * frequency * i) / rate) * 0.5;
      return analyzePCM(samples, rate);
    };
    const bass = tone(80),
      treble = tone(8000);
    const average = (values: Float32Array) =>
      values.reduce((a, b) => a + b, 0) / values.length;
    expect(average(bass.lowPeaks)).toBeGreaterThan(
      average(bass.highPeaks) * 10,
    );
    expect(average(treble.highPeaks)).toBeGreaterThan(
      average(treble.lowPeaks) * 10,
    );
  });
  it("provides a qualified chroma estimate for tonal audio", () => {
    const rate = 11025,
      samples = new Float32Array(rate * 5),
      frequencies = [261.6256, 329.6276, 391.9954];
    for (let i = 0; i < samples.length; i++)
      samples[i] =
        frequencies.reduce(
          (sum, f) => sum + Math.sin((2 * Math.PI * f * i) / rate),
          0,
        ) / 3;
    const analysis = analyzePCM(samples, rate);
    expect(analysis.key).toBe("C major");
    expect(analysis.camelot).toBe("8B");
    expect(analysis.keyConfidence).toBeGreaterThan(0.4);
    expect(analysis.keyConfidence).toBeLessThanOrEqual(1);
  });
  it("avoids reporting a beatgrid for an insufficient clip", () => {
    expect(estimateTempo(new Float32Array(100), 200)).toEqual({
      bpm: null,
      bpmConfidence: 0,
      gridOffset: 0,
    });
  });
});

describe("original demo synthesis", () => {
  it("produces a valid stereo PCM WAV with the specified musical duration and real signal", () => {
    const buffer = createDemoWav(0),
      view = new DataView(buffer);
    expect(new TextDecoder().decode(buffer.slice(0, 4))).toBe("RIFF");
    expect(new TextDecoder().decode(buffer.slice(8, 12))).toBe("WAVE");
    expect(view.getUint16(22, true)).toBe(2);
    expect(view.getUint32(24, true)).toBe(22050);
    const frames = (buffer.byteLength - 44) / 4;
    expect(frames / 22050).toBeCloseTo((128 * 60) / DEMO_TRACKS[0].bpm, 3);
    const samples = new Float32Array(frames);
    for (let i = 0; i < frames; i++)
      samples[i] = view.getInt16(44 + i * 4, true) / 32768;
    expect(samples.some((v) => Math.abs(v) > 0.3)).toBe(true);
    const result = analyzePCM(samples, 22050);
    expect(Math.abs((result.bpm || 0) - DEMO_TRACKS[0].bpm)).toBeLessThan(2);
    expect(result.peaks.some((v) => v > 0.5)).toBe(true);
  });
});
