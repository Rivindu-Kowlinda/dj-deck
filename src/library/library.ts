import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import { parseBlob } from "music-metadata";
import type { Playlist, Track } from "../types";
import { analyzePCM, type AudioAnalysis } from "./analysis";
import { DEMO_TRACKS, createDemoWav } from "./demos";
import { resolvePlaylist } from "./playlist-import";
import {
  base64ToBytes,
  bytesToBase64,
  parseBackup,
  serializeTrack,
  type LibraryBackup,
} from "./backup";

interface LibraryDB extends DBSchema {
  tracks: { key: string; value: Track };
  audio: { key: string; value: Blob };
  playlists: { key: string; value: Playlist };
}
export interface LibrarySnapshot {
  tracks: Track[];
  playlists: Playlist[];
  loading: boolean;
  progress: string;
  error: string | null;
}

class LocalLibrary {
  private db: IDBPDatabase<LibraryDB> | null = null;
  private initialization: Promise<void> | null = null;
  private listeners = new Set<() => void>();
  private snapshot: LibrarySnapshot = {
    tracks: [],
    playlists: [],
    loading: false,
    progress: "",
    error: null,
  };
  private decoder: OfflineAudioContext | null = null;
  private cache = new Map<string, AudioBuffer>();
  private decoding = new Map<string, Promise<AudioBuffer>>();
  private worker: Worker | null = null;
  private nextJob = 0;
  private jobs = new Map<
    number,
    { resolve: (data: any) => void; reject: (error: Error) => void }
  >();
  private importQueue: Promise<unknown> = Promise.resolve();
  private trackWrites = new Map<string, Promise<void>>();
  private playlistWrites: Promise<void> = Promise.resolve();
  subscribe = (callback: () => void) => {
    this.listeners.add(callback);
    return () => {
      this.listeners.delete(callback);
    };
  };
  getSnapshot = () => this.snapshot;
  private publish(patch: Partial<LibrarySnapshot>) {
    this.snapshot = { ...this.snapshot, ...patch };
    for (const callback of this.listeners) callback();
  }
  clearError = () => this.publish({ error: null });

  init = (): Promise<void> => {
    if (this.initialization) return this.initialization;
    this.initialization = (async () => {
      try {
        this.db = await openDB<LibraryDB>("deckroom-library", 1, {
          upgrade(db) {
            db.createObjectStore("tracks", { keyPath: "id" });
            db.createObjectStore("audio");
            db.createObjectStore("playlists", { keyPath: "id" });
          },
        });
        const [tracks, playlists] = await Promise.all([
          this.db.getAll("tracks"),
          this.db.getAll("playlists"),
        ]);
        this.publish({
          tracks: tracks.sort((a, b) => b.added - a.added),
          playlists,
          error: null,
        });
      } catch (error) {
        this.initialization = null;
        this.publish({
          error: `Library storage could not open: ${this.message(error)}`,
        });
        throw error;
      }
    })();
    return this.initialization;
  };
  private message(error: unknown) {
    return error instanceof Error ? error.message : String(error);
  }
  private async database() {
    await this.init();
    if (!this.db) throw new Error("Library storage is unavailable.");
    return this.db;
  }
  private async decode(blob: Blob): Promise<AudioBuffer> {
    this.decoder ??= new OfflineAudioContext(2, 1, 44100);
    return this.decoder.decodeAudioData(await blob.arrayBuffer());
  }
  private cacheBuffer(id: string, buffer: AudioBuffer) {
    this.cache.delete(id);
    this.cache.set(id, buffer);
    let bytes = Array.from(this.cache.values()).reduce(
      (sum, b) => sum + b.length * b.numberOfChannels * 4,
      0,
    );
    while (
      this.cache.size > 4 ||
      (bytes > 256 * 1024 * 1024 && this.cache.size > 1)
    ) {
      const [oldId, oldBuffer] = this.cache.entries().next().value!;
      bytes -= oldBuffer.length * oldBuffer.numberOfChannels * 4;
      this.cache.delete(oldId);
    }
  }
  getBuffer = async (id: string): Promise<AudioBuffer> => {
    const cached = this.cache.get(id);
    if (cached) {
      this.cache.delete(id);
      this.cache.set(id, cached);
      return cached;
    }
    const pending = this.decoding.get(id);
    if (pending) return pending;
    const promise = (async () => {
      const db = await this.database(),
        blob = await db.get("audio", id);
      if (!blob)
        throw new Error(
          "Audio file is missing. Reimport the original file or restore an audio-inclusive backup.",
        );
      const buffer = await this.decode(blob);
      this.cacheBuffer(id, buffer);
      return buffer;
    })();
    this.decoding.set(id, promise);
    try {
      return await promise;
    } finally {
      this.decoding.delete(id);
    }
  };
  private runJob<T>(
    type: "analyze" | "demo",
    data: Record<string, unknown>,
    transfer: Transferable[] = [],
  ): Promise<T> {
    if (typeof Worker === "undefined")
      return Promise.resolve(
        (type === "demo"
          ? createDemoWav(data.index as number)
          : analyzePCM(
              data.samples as Float32Array,
              data.sampleRate as number,
            )) as T,
      );
    if (!this.worker) {
      this.worker = new Worker(
        new URL("./analysis.worker.ts", import.meta.url),
        { type: "module" },
      );
      this.worker.onmessage = (event) => {
        const job = this.jobs.get(event.data.id);
        if (!job) return;
        this.jobs.delete(event.data.id);
        event.data.error
          ? job.reject(new Error(event.data.error))
          : job.resolve(event.data.result);
      };
      this.worker.onerror = (event) => {
        for (const job of this.jobs.values())
          job.reject(
            new Error(event.message || "Audio analysis worker failed."),
          );
        this.jobs.clear();
        this.worker?.terminate();
        this.worker = null;
      };
    }
    return new Promise((resolve, reject) => {
      const id = ++this.nextJob;
      this.jobs.set(id, { resolve, reject });
      this.worker!.postMessage({ id, type, ...data }, transfer);
    });
  }
  private async analyze(buffer: AudioBuffer): Promise<AudioAnalysis> {
    const samples = new Float32Array(buffer.length);
    for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
      const data = buffer.getChannelData(channel);
      for (let i = 0; i < samples.length; i++)
        samples[i] += data[i] / buffer.numberOfChannels;
    }
    return this.runJob<AudioAnalysis>(
      "analyze",
      { samples, sampleRate: buffer.sampleRate },
      [samples.buffer],
    );
  }
  private async importOne(
    file: File,
    override: Partial<Track> = {},
  ): Promise<Track> {
    if (!file.size) throw new Error(`${file.name}: file is empty.`);
    if (file.size > 350 * 1024 * 1024)
      throw new Error(`${file.name}: use a file smaller than 350 MB.`);
    if (
      !file.type.startsWith("audio/") &&
      !/\.(mp3|wav|aif|aiff|flac|m4a|mp4|aac|ogg|opus|webm)$/i.test(file.name)
    )
      throw new Error(`${file.name}: choose a supported audio file.`);
    this.publish({ progress: `Reading ${file.name}` });
    const metadata = await parseBlob(file, {
      skipCovers: false,
      duration: true,
    }).catch(() => null);
    const decodedLimit = 256 * 1024 * 1024;
    const estimatedBytes =
      (metadata?.format.duration || 0) *
      44100 *
      Math.max(2, metadata?.format.numberOfChannels || 2) *
      4;
    if (estimatedBytes > decodedLimit)
      throw new Error(
        `${file.name}: this file would need more than 256 MB of decoded audio. Import a shorter edit to keep live playback stable.`,
      );
    if (!metadata?.format.duration && file.size > 64 * 1024 * 1024)
      throw new Error(
        `${file.name}: duration could not be read safely. Try a WAV/FLAC conversion or an edit below 64 MB.`,
      );
    this.publish({ progress: `Decoding ${file.name}` });
    const buffer = await this.decode(file);
    if (buffer.length * buffer.numberOfChannels * 4 > decodedLimit)
      throw new Error(
        `${file.name}: decoded audio exceeds the 256 MB per-track memory budget.`,
      );
    this.publish({
      progress: `Analyzing ${metadata?.common.title || file.name}`,
    });
    const analysis = await this.analyze(buffer),
      common = metadata?.common;
    let artwork: string | undefined;
    const cover = common?.picture?.[0];
    if (
      cover &&
      cover.data.byteLength < 4 * 1024 * 1024 &&
      /^image\/(jpeg|png|webp|gif)$/.test(cover.format)
    )
      artwork = `data:${cover.format};base64,${bytesToBase64(cover.data)}`;
    const taggedBpm =
      common?.bpm && common.bpm >= 20 && common.bpm <= 400 ? common.bpm : null;
    const track: Track = {
      id: crypto.randomUUID(),
      title: common?.title || file.name.replace(/\.[^.]+$/, ""),
      artist: common?.artist || "Unknown artist",
      album: common?.album || "",
      genre: common?.genre?.join(", ") || "",
      filename: file.name,
      duration: buffer.duration,
      ...analysis,
      bpm: taggedBpm || analysis.bpm,
      bpmConfidence: taggedBpm ? 1 : analysis.bpmConfidence,
      artwork,
      added: Date.now(),
      playCount: 0,
      rating: 0,
      favorite: false,
      color: "#85a9dc",
      comments: "",
      tags: [],
      hotCues: Array(8).fill(null),
      savedLoops: [],
      cue: 0,
      analysisStatus: "ready",
      ...override,
    };
    const db = await this.database(),
      transaction = db.transaction(["tracks", "audio"], "readwrite");
    await transaction.objectStore("tracks").put(track);
    await transaction.objectStore("audio").put(file, track.id);
    await transaction.done;
    this.cacheBuffer(track.id, buffer);
    this.publish({
      tracks: [track, ...this.snapshot.tracks.filter((t) => t.id !== track.id)],
    });
    return track;
  }
  importFiles = (files: File[] | FileList): Promise<Track[]> => {
    const list = Array.from(files);
    const operation = this.importQueue.then(async () => {
      await this.init();
      this.publish({ loading: true, error: null });
      const imported: Track[] = [],
        errors: string[] = [];
      try {
        for (let index = 0; index < list.length; index++) {
          this.publish({ progress: `Importing ${index + 1} / ${list.length}` });
          try {
            imported.push(await this.importOne(list[index]));
          } catch (error) {
            errors.push(this.message(error));
          }
        }
      } finally {
        this.publish({
          loading: false,
          progress: "",
          error: errors.length ? errors.join(" ") : null,
        });
      }
      return imported;
    });
    this.importQueue = operation.catch(() => {});
    return operation;
  };
  loadDemos = (): Promise<Track[]> => {
    const operation = this.importQueue.then(async () => {
      await this.init();
      this.publish({ loading: true, error: null });
      const output: Track[] = [];
      try {
        for (let index = 0; index < DEMO_TRACKS.length; index++) {
          const preset = DEMO_TRACKS[index],
            existing = this.snapshot.tracks.find((t) => t.id === preset.id);
          if (existing) {
            output.push(existing);
            continue;
          }
          this.publish({
            progress: `Synthesizing original demo ${index + 1} / ${DEMO_TRACKS.length}`,
          });
          const wav = await this.runJob<ArrayBuffer>("demo", { index });
          output.push(
            await this.importOne(
              new File([wav], `${preset.title}.wav`, { type: "audio/wav" }),
              {
                id: preset.id,
                title: preset.title,
                artist: "DECKROOM Originals",
                album: "The Practice Sessions",
                genre: preset.genre,
                bpm: preset.bpm,
                bpmConfidence: 1,
                gridOffset: 0,
                color: preset.color,
                demo: true,
                tags: ["original demo"],
                comments:
                  "Original procedural demo, synthesized locally. BPM is known from the composition. Musical key is an analysis estimate.",
              },
            ),
          );
        }
      } catch (error) {
        this.publish({ error: this.message(error) });
        throw error;
      } finally {
        this.publish({ loading: false, progress: "" });
      }
      return output;
    });
    this.importQueue = operation.catch(() => {});
    return operation;
  };
  updateTrack = (id: string, patch: Partial<Track>): Promise<void> => {
    const operation = (this.trackWrites.get(id) || Promise.resolve())
      .catch(() => {})
      .then(async () => {
        const db = await this.database(),
          existing = this.snapshot.tracks.find((t) => t.id === id);
        if (!existing) throw new Error("Track not found.");
        const { blob: _blob, id: _id, ...safe } = patch,
          track = { ...existing, ...safe };
        await db.put("tracks", track);
        this.publish({
          tracks: this.snapshot.tracks.map((t) => (t.id === id ? track : t)),
        });
      });
    this.trackWrites.set(id, operation);
    void operation
      .finally(() => {
        if (this.trackWrites.get(id) === operation) this.trackWrites.delete(id);
      })
      .catch(() => {});
    return operation;
  };
  removeTrack = async (id: string) => {
    const db = await this.database(),
      transaction = db.transaction(
        ["tracks", "audio", "playlists"],
        "readwrite",
      );
    await transaction.objectStore("tracks").delete(id);
    await transaction.objectStore("audio").delete(id);
    const playlists = this.snapshot.playlists.map((p) => ({
      ...p,
      trackIds: p.trackIds.filter((t) => t !== id),
    }));
    for (const p of playlists)
      await transaction.objectStore("playlists").put(p);
    await transaction.done;
    this.cache.delete(id);
    this.publish({
      tracks: this.snapshot.tracks.filter((t) => t.id !== id),
      playlists,
    });
  };
  createPlaylist = async (
    name: string,
    smart?: Playlist["smart"],
  ): Promise<Playlist> => {
    if (!name.trim()) throw new Error("Enter a playlist name.");
    const playlist: Playlist = {
      id: crypto.randomUUID(),
      name: name.trim().slice(0, 120),
      trackIds: [],
      ...(smart ? { smart } : {}),
    };
    const db = await this.database();
    await db.put("playlists", playlist);
    this.publish({ playlists: [...this.snapshot.playlists, playlist] });
    return playlist;
  };
  importPlaylist = async (file: File) => {
    await this.init();
    if (!/\.(m3u8?|pls)$/i.test(file.name))
      throw new Error("Choose an M3U, M3U8 or PLS playlist.");
    if (file.size > 2 * 1024 * 1024)
      throw new Error("Playlist text exceeds the 2 MB import limit.");
    const report = resolvePlaylist(
        await file.text(),
        file.name,
        this.snapshot.tracks,
      ),
      playlist = await this.createPlaylist(report.name);
    await this.updatePlaylist(playlist.id, { trackIds: report.trackIds });
    return { ...report, playlist: { ...playlist, trackIds: report.trackIds } };
  };
  private updatePlaylist(
    id: string,
    patch: Partial<Playlist> | ((playlist: Playlist) => Partial<Playlist>),
  ) {
    const operation = this.playlistWrites
      .catch(() => {})
      .then(async () => {
        const db = await this.database(),
          existing = this.snapshot.playlists.find((p) => p.id === id);
        if (!existing) throw new Error("Playlist not found.");
        const playlist = {
          ...existing,
          ...(typeof patch === "function" ? patch(existing) : patch),
          id,
        };
        await db.put("playlists", playlist);
        this.publish({
          playlists: this.snapshot.playlists.map((p) =>
            p.id === id ? playlist : p,
          ),
        });
      });
    this.playlistWrites = operation;
    return operation;
  }
  renamePlaylist = (id: string, name: string) =>
    this.updatePlaylist(id, {
      name: name.trim().slice(0, 120) || "Untitled playlist",
    });
  updateSmartPlaylist = (id: string, smart: Playlist["smart"]) =>
    this.updatePlaylist(id, { smart });
  deletePlaylist = async (id: string) => {
    const db = await this.database();
    await db.delete("playlists", id);
    this.publish({
      playlists: this.snapshot.playlists.filter((p) => p.id !== id),
    });
  };
  addToPlaylist = (id: string, trackId: string) =>
    this.updatePlaylist(id, (playlist) => {
      if (playlist.smart)
        throw new Error(
          "Smart playlists select tracks from their rules. Edit the playlist rules to change its selection.",
        );
      return {
        trackIds: playlist.trackIds.includes(trackId)
          ? playlist.trackIds
          : [...playlist.trackIds, trackId],
      };
    });
  removeFromPlaylist = (id: string, trackId: string) =>
    this.updatePlaylist(id, (playlist) => ({
      trackIds: playlist.trackIds.filter((t) => t !== trackId),
    }));
  exportBackup = async (includeAudio = true) => {
    const db = await this.database();
    this.publish({
      loading: true,
      progress: includeAudio
        ? "Preparing backup with local audio"
        : "Preparing metadata backup",
      error: null,
    });
    try {
      if (includeAudio) {
        let totalBytes = 0;
        for (const track of this.snapshot.tracks) {
          const audio = await db.get("audio", track.id);
          totalBytes += audio?.size || 0;
        }
        if (totalBytes > 128 * 1024 * 1024)
          throw new Error(
            "Audio exceeds the 128 MB browser backup budget. Use METADATA backup to preserve preparation data and retain your original audio files separately.",
          );
      }
      const tracks = [];
      for (const track of this.snapshot.tracks) {
        const serialized = serializeTrack(track),
          audio = includeAudio ? await db.get("audio", track.id) : null;
        if (audio)
          serialized.audio = {
            type: audio.type,
            data: bytesToBase64(new Uint8Array(await audio.arrayBuffer())),
          };
        tracks.push(serialized);
      }
      const backup: LibraryBackup = {
        format: "deckroom-library",
        version: 1,
        created: new Date().toISOString(),
        tracks,
        playlists: this.snapshot.playlists,
      };
      const blob = new Blob([JSON.stringify(backup)], {
          type: "application/json",
        }),
        url = URL.createObjectURL(blob),
        link = document.createElement("a");
      link.href = url;
      link.download = `deckroom-library-${new Date().toISOString().slice(0, 10)}.json`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      this.publish({ error: this.message(error) });
      throw error;
    } finally {
      this.publish({ loading: false, progress: "" });
    }
  };
  importBackup = async (file: File) => {
    const db = await this.database();
    this.publish({
      loading: true,
      progress: "Restoring library backup",
      error: null,
    });
    try {
      if (file.size > 200 * 1024 * 1024)
        throw new Error("Backup exceeds the 200 MB browser restore limit.");
      const backup = parseBackup(await file.text());
      // Decode all base64 before starting the transaction; validation failures cannot partially restore a library.
      const items = backup.tracks.map(({ track, audio }) => ({
        track,
        blob: audio
          ? new Blob([base64ToBytes(audio.data)], { type: audio.type })
          : null,
      }));
      const transaction = db.transaction(
        ["tracks", "audio", "playlists"],
        "readwrite",
      );
      for (const { track, blob } of items) {
        await transaction.objectStore("tracks").put(track);
        if (blob) await transaction.objectStore("audio").put(blob, track.id);
      }
      for (const playlist of backup.playlists)
        await transaction.objectStore("playlists").put(playlist);
      await transaction.done;
      this.cache.clear();
      this.publish({
        tracks: (await db.getAll("tracks")).sort((a, b) => b.added - a.added),
        playlists: await db.getAll("playlists"),
      });
    } catch (error) {
      this.publish({ error: this.message(error) });
      throw error;
    } finally {
      this.publish({ loading: false, progress: "" });
    }
  };
  relinkTrack = async (id: string, file: File) => {
    await this.init();
    const original = this.snapshot.tracks.find((t) => t.id === id);
    if (!original) throw new Error("Track not found.");
    this.publish({
      loading: true,
      progress: `Relinking ${original.title}`,
      error: null,
    });
    try {
      const updated = await this.importOne(file, {
        id,
        title: original.title,
        artist: original.artist,
        album: original.album,
        genre: original.genre,
        bpm: original.bpm,
        bpmConfidence: original.bpmConfidence,
        key: original.key,
        keyConfidence: original.keyConfidence,
        camelot: original.camelot,
        gridOffset: original.gridOffset,
        added: original.added,
        playCount: original.playCount,
        lastPlayed: original.lastPlayed,
        rating: original.rating,
        favorite: original.favorite,
        color: original.color,
        comments: original.comments,
        tags: original.tags,
        hotCues: original.hotCues,
        savedLoops: original.savedLoops,
        cue: original.cue,
        demo: original.demo,
      });
      if (Math.abs(updated.duration - original.duration) > 0.5)
        this.publish({
          error:
            "Relinked audio has a different duration. Check its saved cues and beatgrid before performing.",
        });
    } catch (error) {
      this.publish({ error: this.message(error) });
      throw error;
    } finally {
      this.publish({ loading: false, progress: "" });
    }
  };
}
export const library = new LocalLibrary();
