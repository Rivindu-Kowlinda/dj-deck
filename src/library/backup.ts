import type { Playlist, Track } from "../types";

export interface BackupTrack extends Omit<
  Track,
  "peaks" | "lowPeaks" | "midPeaks" | "highPeaks" | "blob"
> {
  peaks: number[];
  lowPeaks: number[];
  midPeaks: number[];
  highPeaks: number[];
  audio?: { type: string; data: string };
}
export interface LibraryBackup {
  format: "deckroom-library";
  version: 1;
  created: string;
  tracks: BackupTrack[];
  playlists: Playlist[];
}
const finite = (value: unknown, fallback = 0) =>
  typeof value === "number" && Number.isFinite(value) ? value : fallback;
const string = (value: unknown, fallback = "") =>
  typeof value === "string" ? value.slice(0, 10000) : fallback;

export function serializeTrack(track: Track): BackupTrack {
  const { blob: _blob, ...rest } = track;
  return {
    ...rest,
    peaks: Array.from(track.peaks),
    lowPeaks: Array.from(track.lowPeaks),
    midPeaks: Array.from(track.midPeaks),
    highPeaks: Array.from(track.highPeaks),
  };
}

export function deserializeTrack(raw: unknown): Track {
  if (!raw || typeof raw !== "object")
    throw new Error("Invalid track in backup.");
  const t = raw as Record<string, unknown>;
  if (typeof t.id !== "string" || !t.id || t.id.length > 200)
    throw new Error("A backup track is missing a valid ID.");
  const peak = (value: unknown) => {
    if (!Array.isArray(value) || value.length > 100000)
      throw new Error("Invalid waveform data in backup.");
    return Float32Array.from(
      value.map((v) => Math.max(0, Math.min(4, finite(v)))),
    );
  };
  const duration = Math.max(0, finite(t.duration));
  const position = (value: unknown) =>
    Math.max(0, Math.min(duration, finite(value)));
  const cues = Array.isArray(t.hotCues)
    ? t.hotCues.slice(0, 16).map((c) =>
        c && typeof c === "object"
          ? {
              position: position(c.position),
              label: string(c.label),
              color: string(c.color, "#e7a54b"),
            }
          : null,
      )
    : [];
  while (cues.length < 8) cues.push(null);
  return {
    id: t.id,
    title: string(t.title, "Untitled"),
    artist: string(t.artist, "Unknown artist"),
    album: string(t.album),
    genre: string(t.genre),
    filename: string(t.filename),
    duration,
    bpm:
      typeof t.bpm === "number" && t.bpm >= 20 && t.bpm <= 400 ? t.bpm : null,
    bpmConfidence: Math.max(0, Math.min(1, finite(t.bpmConfidence))),
    key: typeof t.key === "string" ? string(t.key) : null,
    camelot: typeof t.camelot === "string" ? string(t.camelot) : null,
    keyConfidence: Math.max(0, Math.min(1, finite(t.keyConfidence))),
    gridOffset: position(t.gridOffset),
    peaks: peak(t.peaks),
    lowPeaks: peak(t.lowPeaks),
    midPeaks: peak(t.midPeaks),
    highPeaks: peak(t.highPeaks),
    artwork:
      typeof t.artwork === "string" &&
      /^data:image\/(png|jpeg|webp|gif);base64,/.test(t.artwork) &&
      t.artwork.length < 12000000
        ? t.artwork
        : undefined,
    added: finite(t.added, Date.now()),
    playCount: Math.max(0, Math.floor(finite(t.playCount))),
    lastPlayed:
      typeof t.lastPlayed === "number" ? finite(t.lastPlayed) : undefined,
    rating: Math.max(0, Math.min(5, Math.floor(finite(t.rating)))),
    favorite: t.favorite === true,
    color: string(t.color, "#87929c"),
    comments: string(t.comments),
    tags: Array.isArray(t.tags)
      ? t.tags
          .filter((v) => typeof v === "string")
          .slice(0, 50)
          .map((v) => v.slice(0, 100))
      : [],
    hotCues: cues,
    savedLoops: Array.isArray(t.savedLoops)
      ? t.savedLoops
          .filter((l) => l && typeof l === "object")
          .slice(0, 64)
          .map((l) => ({
            start: position(l.start),
            end: position(l.end),
            label: string(l.label),
          }))
          .filter((l) => l.end > l.start)
      : [],
    cue: position(t.cue),
    loudness: finite(t.loudness, -96),
    analysisStatus: "ready",
    demo: t.demo === true,
  };
}

export function parseBackup(text: string): {
  tracks: { track: Track; audio?: { type: string; data: string } }[];
  playlists: Playlist[];
} {
  const data = JSON.parse(text) as LibraryBackup;
  if (
    data.format !== "deckroom-library" ||
    data.version !== 1 ||
    !Array.isArray(data.tracks) ||
    !Array.isArray(data.playlists)
  )
    throw new Error("This is not a supported DECKROOM library backup.");
  if (data.tracks.length > 100000 || data.playlists.length > 10000)
    throw new Error("This backup exceeds library limits.");
  const seen = new Set<string>();
  const tracks = data.tracks.map((raw) => {
    const track = deserializeTrack(raw);
    if (seen.has(track.id)) throw new Error("Duplicate track IDs in backup.");
    seen.add(track.id);
    if (
      raw.audio &&
      (!raw.audio.data ||
        typeof raw.audio.data !== "string" ||
        !/^[A-Za-z0-9+/]*={0,2}$/.test(raw.audio.data))
    )
      throw new Error("Invalid audio data in backup.");
    return {
      track,
      audio: raw.audio
        ? { type: string(raw.audio.type, "audio/wav"), data: raw.audio.data }
        : undefined,
    };
  });
  const playlistIds = new Set<string>();
  const playlists = data.playlists.map((p) => {
    if (
      !p ||
      typeof p.id !== "string" ||
      !p.id ||
      typeof p.name !== "string" ||
      !Array.isArray(p.trackIds) ||
      playlistIds.has(p.id)
    )
      throw new Error("Invalid playlist in backup.");
    playlistIds.add(p.id);
    const smart =
      p.smart && typeof p.smart === "object"
        ? {
            bpmMin:
              typeof p.smart.bpmMin === "number"
                ? Math.max(20, Math.min(400, finite(p.smart.bpmMin)))
                : undefined,
            bpmMax:
              typeof p.smart.bpmMax === "number"
                ? Math.max(20, Math.min(400, finite(p.smart.bpmMax)))
                : undefined,
            key:
              typeof p.smart.key === "string"
                ? p.smart.key.slice(0, 30)
                : undefined,
            favorite: p.smart.favorite === true,
          }
        : undefined;
    return {
      id: p.id,
      name: p.name.slice(0, 200),
      trackIds: [...new Set(p.trackIds.filter((id) => seen.has(id)))],
      smart,
    };
  });
  return { tracks, playlists };
}

export function bytesToBase64(bytes: Uint8Array): string {
  const parts: string[] = [];
  for (let i = 0; i < bytes.length; i += 0x8000)
    parts.push(String.fromCharCode(...bytes.subarray(i, i + 0x8000)));
  return btoa(parts.join(""));
}
export function base64ToBytes(value: string): Uint8Array<ArrayBuffer> {
  const binary = atob(value),
    bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}
