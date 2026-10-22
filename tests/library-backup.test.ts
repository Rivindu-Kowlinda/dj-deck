import { describe, expect, it } from "vitest";
import {
  base64ToBytes,
  bytesToBase64,
  deserializeTrack,
  parseBackup,
  serializeTrack,
} from "../src/library/backup";
import type { Track } from "../src/types";
const track: Track = {
  id: "test-track",
  title: "Original",
  artist: "Test artist",
  album: "",
  genre: "House",
  filename: "original.wav",
  duration: 60,
  bpm: 124,
  bpmConfidence: 0.8,
  key: "A minor",
  camelot: "8A",
  keyConfidence: 0.7,
  gridOffset: 0.12,
  peaks: new Float32Array([0.1, 0.5, 0.8]),
  lowPeaks: new Float32Array([0.1, 0.4, 0.7]),
  midPeaks: new Float32Array([0.1, 0.2, 0.4]),
  highPeaks: new Float32Array([0.1, 0.1, 0.3]),
  added: 1,
  playCount: 3,
  lastPlayed: 5,
  rating: 4,
  favorite: true,
  color: "#e7a54b",
  comments: "test",
  tags: ["warmup"],
  hotCues: [
    { position: 3, label: "Intro", color: "#e7a54b" },
    null,
    null,
    null,
    null,
    null,
    null,
    null,
  ],
  savedLoops: [{ start: 8, end: 16, label: "Break" }],
  cue: 3,
  loudness: -15,
  analysisStatus: "ready",
};

describe("library backups", () => {
  it("round-trips typed waveforms, preparation data and linked playlists", () => {
    const serialized = serializeTrack(track),
      audio = {
        type: "audio/wav",
        data: bytesToBase64(new Uint8Array([0, 255, 48, 10])),
      };
    const backup = parseBackup(
      JSON.stringify({
        format: "deckroom-library",
        version: 1,
        created: "2026-10-22",
        tracks: [{ ...serialized, audio }],
        playlists: [
          { id: "crate", name: "Warmup", trackIds: ["test-track", "missing"] },
        ],
      }),
    );
    expect(backup.tracks[0].track).toEqual({
      ...track,
      demo: false,
      artwork: undefined,
    });
    expect(backup.tracks[0].track.peaks).toBeInstanceOf(Float32Array);
    expect(base64ToBytes(backup.tracks[0].audio!.data)).toEqual(
      new Uint8Array([0, 255, 48, 10]),
    );
    expect(backup.playlists[0].trackIds).toEqual(["test-track"]);
  });
  it("rejects unrelated formats and repeated IDs before modifying storage", () => {
    expect(() => parseBackup("{}")).toThrow("supported");
    expect(() =>
      parseBackup(
        JSON.stringify({
          format: "deckroom-library",
          version: 1,
          tracks: [serializeTrack(track), serializeTrack(track)],
          playlists: [],
        }),
      ),
    ).toThrow("Duplicate");
    expect(() =>
      deserializeTrack({ ...serializeTrack(track), peaks: "not samples" }),
    ).toThrow("waveform");
  });
  it("validates cue bounds and strips unsupported artwork URLs", () => {
    const result = deserializeTrack({
      ...serializeTrack(track),
      hotCues: [{ position: 100, label: "End", color: "#ffffff" }],
      artwork: "javascript:alert(1)",
      rating: 80,
      gridOffset: -5,
    });
    expect(result.hotCues[0]?.position).toBe(60);
    expect(result.artwork).toBeUndefined();
    expect(result.rating).toBe(5);
    expect(result.gridOffset).toBe(0);
  });
  it("encodes all byte values without lossy text conversion", () => {
    const bytes = Uint8Array.from({ length: 100000 }, (_, i) => i % 256);
    expect(base64ToBytes(bytesToBase64(bytes))).toEqual(bytes);
  });
});
