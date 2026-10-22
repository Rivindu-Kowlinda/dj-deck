import { describe, expect, it } from "vitest";
import { resolvePlaylist } from "../src/library/playlist-import";
import { compatibleKeys, matchesPlaylist } from "../src/library/harmony";
import type { Track } from "../src/types";

const tracks = [
  { id: "one", title: "First record", filename: "After Hours.wav" },
  { id: "two", title: "Second record", filename: "Pulse.mp3" },
  { id: "three", title: "Third record", filename: "Blue.flac" },
];

describe("local playlist reference import", () => {
  it("resolves UTF-8 M3U paths, preserves order and reports missing and remote audio honestly", () => {
    const result = resolvePlaylist(
      "\uFEFF#EXTM3U\n#PLAYLIST:Warmup\n#EXTINF:10,Second record\nC:\\Music\\Pulse.mp3\nfile:///Users/DJ/After%20Hours.wav\nmissing.wav\nhttps://example.com/Blue.flac\n./Pulse.mp3",
      "warmup.m3u8",
      tracks,
    );
    expect(result.name).toBe("Warmup");
    expect(result.total).toBe(5);
    expect(result.trackIds).toEqual(["two", "one"]);
    expect(result.duplicates).toBe(1);
    expect(result.unresolved).toHaveLength(2);
    expect(result.unresolved[0].reference).toBe("missing.wav");
    expect(result.unresolved[1].reason).toContain("Remote");
  });
  it("orders PLS file entries numerically and matches an exact title when a renamed file is unavailable", () => {
    const result = resolvePlaylist(
      "[playlist]\nFile3=Blue.flac\nFile1=unknown-rename.wav\nTitle1=First record\nFile2=Pulse.mp3\nNumberOfEntries=3\nVersion=2",
      "Club.pls",
      tracks,
    );
    expect(result.name).toBe("Club");
    expect(result.trackIds).toEqual(["one", "two", "three"]);
    expect(result.unresolved).toEqual([]);
  });
  it("does not arbitrarily choose one of two tracks with an identical filename", () => {
    const result = resolvePlaylist("Pulse.mp3", "Ambiguous.m3u", [
      ...tracks,
      { id: "another", title: "Another pulse", filename: "pulse.mp3" },
    ]);
    expect(result.trackIds).toEqual([]);
    expect(result.unresolved[0].reason).toContain("Ambiguous");
  });
  it("refuses excessive input before parsing", () => {
    expect(() =>
      resolvePlaylist("x".repeat(2 * 1024 * 1024 + 1), "big.m3u", tracks),
    ).toThrow("2 MB");
  });
});

describe("harmonic and smart preparation rules", () => {
  it("wraps Camelot neighbors and includes the relative mode", () => {
    expect(compatibleKeys("1a")).toEqual(["1A", "1B", "12A", "2A"]);
    expect(compatibleKeys("12B")).toEqual(["12B", "12A", "11B", "1B"]);
    expect(compatibleKeys("13A")).toEqual([]);
  });
  it("applies all smart rules to actual track data and excludes unknown tempo", () => {
    const playlist = {
      id: "smart",
      name: "Warmup",
      trackIds: [],
      smart: { bpmMin: 120, bpmMax: 128, key: "8A", favorite: true },
    };
    const track = {
      id: "one",
      bpm: 124,
      key: "A minor",
      camelot: "8A",
      favorite: true,
    } as Track;
    expect(matchesPlaylist(track, playlist)).toBe(true);
    expect(matchesPlaylist({ ...track, bpm: null }, playlist)).toBe(false);
    expect(matchesPlaylist({ ...track, bpm: 129 }, playlist)).toBe(false);
    expect(matchesPlaylist({ ...track, camelot: "9A" }, playlist)).toBe(false);
    expect(matchesPlaylist({ ...track, favorite: false }, playlist)).toBe(
      false,
    );
    expect(
      matchesPlaylist(track, {
        id: "fixed",
        name: "Manual",
        trackIds: ["one"],
      }),
    ).toBe(true);
  });
});
