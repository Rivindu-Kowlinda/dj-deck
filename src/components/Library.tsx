import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  ArrowDown,
  ArrowUp,
  ChevronRight,
  Clock3,
  Disc3,
  Download,
  Folder,
  Heart,
  Library as LibraryIcon,
  ListMusic,
  MoreHorizontal,
  Music2,
  Plus,
  Search,
  SlidersHorizontal,
  Star,
  Upload,
  X,
} from "lucide-react";
import type { DeckId, Playlist, Track } from "../types";
import { library } from "../library/library";
import { compatibleKeys, matchesPlaylist } from "../library/harmony";
import type { PlaylistImportReport } from "../library/playlist-import";
import "./library.css";

interface LibraryProps {
  onLoad: (deck: DeckId, track: Track) => void;
  onImport?: () => void;
  expanded?: boolean;
  selectedTrackId?: string;
  onSelect?: (id: string) => void;
}
const formatTime = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
const confidence = (value: number) => `${Math.round(value * 100)}% confidence`;
type SortKey =
  "title" | "artist" | "bpm" | "camelot" | "duration" | "rating" | "added";
type ColumnId =
  | "favorite"
  | "title"
  | "artist"
  | "bpm"
  | "key"
  | "duration"
  | "wave"
  | "genre"
  | "rating"
  | "actions";
interface LibraryColumn {
  id: ColumnId;
  width: number;
}
const defaultColumns: LibraryColumn[] = [
  { id: "favorite", width: 34 },
  { id: "title", width: 250 },
  { id: "artist", width: 140 },
  { id: "bpm", width: 70 },
  { id: "key", width: 55 },
  { id: "duration", width: 58 },
  { id: "wave", width: 120 },
  { id: "genre", width: 110 },
  { id: "rating", width: 80 },
  { id: "actions", width: 33 },
];
const columnClass = (id: ColumnId) =>
  id === "wave"
    ? "library-wave-column"
    : id === "genre"
      ? "library-genre-column"
      : "";
function readColumns(): LibraryColumn[] {
  try {
    const saved = JSON.parse(
      localStorage.getItem("deckroom-library-columns") || "null",
    ) as LibraryColumn[];
    if (
      Array.isArray(saved) &&
      saved.length === defaultColumns.length &&
      new Set(saved.map((c) => c.id)).size === defaultColumns.length &&
      saved.every(
        (c) =>
          defaultColumns.some((d) => d.id === c.id) &&
          typeof c.width === "number" &&
          c.width >= 30 &&
          c.width <= 600,
      )
    )
      return saved;
  } catch {}
  return defaultColumns;
}

function SmartPlaylistEditor({
  playlist,
  onClose,
  onSaved,
}: {
  playlist: Playlist | null;
  onClose: () => void;
  onSaved: (id: string) => void;
}) {
  const [name, setName] = useState(playlist?.name || ""),
    [minimum, setMinimum] = useState(String(playlist?.smart?.bpmMin ?? "")),
    [maximum, setMaximum] = useState(String(playlist?.smart?.bpmMax ?? "")),
    [key, setKey] = useState(playlist?.smart?.key || ""),
    [favorite, setFavorite] = useState(playlist?.smart?.favorite || false),
    [error, setError] = useState("");
  const save = async () => {
    try {
      if (!name.trim()) throw new Error("Enter a playlist name.");
      if (minimum && maximum && Number(minimum) > Number(maximum))
        throw new Error("Minimum BPM must not exceed maximum BPM.");
      const rules = {
        bpmMin: minimum ? Number(minimum) : undefined,
        bpmMax: maximum ? Number(maximum) : undefined,
        key: key || undefined,
        favorite,
      };
      if (playlist) {
        await library.renamePlaylist(playlist.id, name);
        await library.updateSmartPlaylist(playlist.id, rules);
        onSaved(playlist.id);
      } else {
        const created = await library.createPlaylist(name, rules);
        onSaved(created.id);
      }
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };
  return (
    <div className="library-modal-shade" onClick={onClose}>
      <section
        className="track-editor smart-playlist-editor"
        role="dialog"
        aria-modal="true"
        aria-label="Smart playlist rules"
        onClick={(e) => e.stopPropagation()}
      >
        <header>
          <div>
            <span className="library-eyebrow">DYNAMIC COLLECTION</span>
            <h2>
              {playlist ? "Edit smart playlist" : "Create smart playlist"}
            </h2>
          </div>
          <button aria-label="Close smart playlist editor" onClick={onClose}>
            <X size={18} />
          </button>
        </header>
        <div className="editor-fields">
          <label className="editor-full">
            Playlist name
            <input
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Late night selections"
            />
          </label>
          <label>
            Minimum BPM
            <input
              type="number"
              min="20"
              max="400"
              placeholder="Any"
              value={minimum}
              onChange={(e) => setMinimum(e.target.value)}
            />
          </label>
          <label>
            Maximum BPM
            <input
              type="number"
              min="20"
              max="400"
              placeholder="Any"
              value={maximum}
              onChange={(e) => setMaximum(e.target.value)}
            />
          </label>
          <label>
            Camelot key
            <select value={key} onChange={(e) => setKey(e.target.value)}>
              <option value="">Any key</option>
              {Array.from({ length: 12 }, (_, i) =>
                ["A", "B"].map((mode) => (
                  <option key={`${i + 1}${mode}`} value={`${i + 1}${mode}`}>
                    {i + 1}
                    {mode}
                  </option>
                )),
              )}
            </select>
          </label>
          <label className="smart-favorite">
            <input
              type="checkbox"
              checked={favorite}
              onChange={(e) => setFavorite(e.target.checked)}
            />{" "}
            Favorites only
          </label>
        </div>
        <p className="editor-note">
          Tracks join automatically when all rules match. Changes to BPM, key or
          favorite status update this collection immediately.
        </p>
        {error && <p role="alert">{error}</p>}
        <footer>
          <button onClick={onClose}>Cancel</button>
          <button className="library-primary" onClick={() => void save()}>
            Save smart playlist
          </button>
        </footer>
      </section>
    </div>
  );
}

function HarmonicWheel({
  value,
  onChange,
}: {
  value: string;
  onChange: (key: string) => void;
}) {
  const compatible = compatibleKeys(value);
  return (
    <svg
      className="harmonic-wheel"
      viewBox="0 0 160 160"
      aria-label="Camelot harmonic mixing wheel"
    >
      <circle cx="80" cy="80" r="60" fill="none" stroke="#2e3e46" />
      <circle cx="80" cy="80" r="39" fill="none" stroke="#2e3e46" />
      {Array.from({ length: 12 }, (_, i) =>
        ["A", "B"].map((mode) => {
          const key = `${i + 1}${mode}`,
            angle = ((i + 1) / 12) * Math.PI * 2 - Math.PI / 2,
            radius = mode === "B" ? 61 : 39,
            x = 80 + Math.cos(angle) * radius,
            y = 80 + Math.sin(angle) * radius;
          return (
            <g
              key={key}
              role="button"
              aria-label={`Use ${key} as harmonic reference`}
              tabIndex={0}
              onClick={() => onChange(key)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onChange(key);
                }
              }}
            >
              <circle
                cx={x}
                cy={y}
                r={mode === "B" ? 10 : 8}
                fill={
                  value === key
                    ? "#d7a158"
                    : compatible.includes(key)
                      ? "#324a3d"
                      : "#1c2932"
                }
                stroke={
                  value === key
                    ? "#f1c282"
                    : compatible.includes(key)
                      ? "#739b7e"
                      : "#35464e"
                }
              />
              <text
                x={x}
                y={y + 2.5}
                textAnchor="middle"
                fill={
                  value === key
                    ? "#15191b"
                    : compatible.includes(key)
                      ? "#b5d4bd"
                      : "#7f9ca9"
                }
                fontSize={mode === "B" ? 7 : 6}
              >
                {key}
              </text>
            </g>
          );
        }),
      )}
      <text x="80" y="78" textAnchor="middle" fill="#d5b17c" fontSize="9">
        {value || "KEY"}
      </text>
      <text x="80" y="88" textAnchor="middle" fill="#526b77" fontSize="4.5">
        HARMONIC MIXING
      </text>
    </svg>
  );
}

function MiniWave({ track }: { track: Track }) {
  const points = useMemo(() => {
    const result = [];
    for (let i = 0; i < 68; i++) {
      const index = Math.floor((i * track.peaks.length) / 68),
        level = Math.max(1, Math.min(12, (track.peaks[index] || 0) * 14));
      result.push(`M${i * 1.7} ${14 - level}v${level * 2}`);
    }
    return result.join(" ");
  }, [track.peaks]);
  return (
    <svg
      className="library-miniwave"
      viewBox="0 0 116 28"
      role="img"
      aria-label={`Waveform for ${track.title}`}
    >
      <path d={points} fill="none" stroke={track.color} strokeWidth="1" />
    </svg>
  );
}

function TrackEditor({
  track,
  onClose,
}: {
  track: Track;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState(track),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const update = <K extends keyof Track>(key: K, value: Track[K]) =>
    setDraft((previous) => ({ ...previous, [key]: value }));
  const save = async () => {
    setBusy(true);
    try {
      await library.updateTrack(track.id, {
        title: draft.title,
        artist: draft.artist,
        album: draft.album,
        genre: draft.genre,
        bpm: draft.bpm,
        key: draft.key,
        camelot: draft.camelot,
        gridOffset: draft.gridOffset,
        comments: draft.comments,
        tags: draft.tags,
        hotCues: draft.hotCues,
        color: draft.color,
        bpmConfidence: draft.bpm !== track.bpm ? 1 : track.bpmConfidence,
      });
      onClose();
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="library-modal-shade" onClick={onClose}>
      <section
        className="track-editor"
        role="dialog"
        aria-modal="true"
        aria-label="Track preparation"
        onClick={(e) => e.stopPropagation()}
      >
        <header>
          <div>
            <span className="library-eyebrow">TRACK PREPARATION</span>
            <h2>{track.title}</h2>
          </div>
          <button aria-label="Close track preparation" onClick={onClose}>
            <X size={18} />
          </button>
        </header>
        <div className="editor-fields">
          <label>
            Title
            <input
              value={draft.title}
              onChange={(e) => update("title", e.target.value)}
            />
          </label>
          <label>
            Artist
            <input
              value={draft.artist}
              onChange={(e) => update("artist", e.target.value)}
            />
          </label>
          <label>
            Album
            <input
              value={draft.album}
              onChange={(e) => update("album", e.target.value)}
            />
          </label>
          <label>
            Genre
            <input
              value={draft.genre}
              onChange={(e) => update("genre", e.target.value)}
            />
          </label>
          <label>
            BPM <small>{confidence(track.bpmConfidence)}</small>
            <div className="editor-inline">
              <input
                type="number"
                min="20"
                max="400"
                step="0.1"
                value={draft.bpm ?? ""}
                onChange={(e) =>
                  update(
                    "bpm",
                    e.target.value
                      ? Math.min(400, Math.max(20, Number(e.target.value)))
                      : null,
                  )
                }
              />
              <button
                title="Halve BPM"
                onClick={() => update("bpm", draft.bpm ? draft.bpm / 2 : null)}
              >
                ÷2
              </button>
              <button
                title="Double BPM"
                onClick={() => update("bpm", draft.bpm ? draft.bpm * 2 : null)}
              >
                ×2
              </button>
            </div>
          </label>
          <label>
            First beat (seconds)
            <input
              type="number"
              min="0"
              max={track.duration}
              step="0.005"
              value={draft.gridOffset}
              onChange={(e) =>
                update(
                  "gridOffset",
                  Math.max(0, Math.min(track.duration, Number(e.target.value))),
                )
              }
            />
          </label>
          <label>
            Key estimate <small>{confidence(track.keyConfidence)}</small>
            <input
              value={draft.key || ""}
              onChange={(e) => update("key", e.target.value || null)}
            />
          </label>
          <label>
            Camelot
            <input
              value={draft.camelot || ""}
              onChange={(e) => update("camelot", e.target.value || null)}
            />
          </label>
          <label>
            Tags, comma separated
            <input
              value={draft.tags.join(", ")}
              onChange={(e) =>
                update(
                  "tags",
                  e.target.value.split(",").map((t) => t.trim()),
                )
              }
            />
          </label>
          <label>
            Track color
            <input
              type="color"
              value={
                /^#[0-9a-fA-F]{6}$/.test(draft.color) ? draft.color : "#85a9dc"
              }
              onChange={(e) => update("color", e.target.value)}
            />
          </label>
          <label className="editor-full">
            Comments
            <textarea
              rows={2}
              value={draft.comments}
              onChange={(e) => update("comments", e.target.value)}
            />
          </label>
        </div>
        <div className="editor-cues">
          <h3>
            HOT CUES <span>Position · label · color</span>
          </h3>
          {draft.hotCues.slice(0, 8).map((cue, index) => (
            <div className="editor-cue" key={index}>
              <b style={{ color: cue?.color }}>
                {String.fromCharCode(65 + index)}
              </b>
              {cue ? (
                <>
                  <input
                    aria-label={`Cue ${index + 1} position`}
                    type="number"
                    min="0"
                    max={track.duration}
                    step="0.01"
                    value={cue.position}
                    onChange={(e) =>
                      update(
                        "hotCues",
                        draft.hotCues.map((c, i) =>
                          i === index
                            ? {
                                ...cue,
                                position: Math.max(
                                  0,
                                  Math.min(
                                    track.duration,
                                    Number(e.target.value),
                                  ),
                                ),
                              }
                            : c,
                        ),
                      )
                    }
                  />
                  <input
                    aria-label={`Cue ${index + 1} label`}
                    value={cue.label}
                    onChange={(e) =>
                      update(
                        "hotCues",
                        draft.hotCues.map((c, i) =>
                          i === index ? { ...cue, label: e.target.value } : c,
                        ),
                      )
                    }
                  />
                  <input
                    aria-label={`Cue ${index + 1} color`}
                    type="color"
                    value={cue.color}
                    onChange={(e) =>
                      update(
                        "hotCues",
                        draft.hotCues.map((c, i) =>
                          i === index ? { ...cue, color: e.target.value } : c,
                        ),
                      )
                    }
                  />
                  <button
                    aria-label={`Delete cue ${index + 1}`}
                    onClick={() =>
                      update(
                        "hotCues",
                        draft.hotCues.map((c, i) => (i === index ? null : c)),
                      )
                    }
                  >
                    <X size={13} />
                  </button>
                </>
              ) : (
                <span>Unassigned — set on a deck</span>
              )}
            </div>
          ))}
        </div>
        <p className="editor-note">
          Tempo and musical key are estimates. Check the beatgrid by ear.
          Beatgrid changes take effect when the track is loaded again.
        </p>
        {error && <p role="alert">{error}</p>}
        <footer>
          <span>
            {track.filename} · {formatTime(track.duration)} ·{" "}
            {track.loudness.toFixed(1)} dBFS RMS
          </span>
          <button onClick={onClose}>Cancel</button>
          <button
            className="library-primary"
            disabled={busy}
            onClick={() => void save()}
          >
            {busy ? "Saving…" : "Save changes"}
          </button>
        </footer>
      </section>
    </div>
  );
}

function BulkPreparation({
  tracks,
  onClose,
}: {
  tracks: Track[];
  onClose: () => void;
}) {
  const [tags, setTags] = useState(""),
    [genre, setGenre] = useState(""),
    [rating, setRating] = useState(""),
    [favorite, setFavorite] = useState(""),
    [color, setColor] = useState("#e7a54b"),
    [applyColor, setApplyColor] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const save = async () => {
    setBusy(true);
    try {
      await Promise.all(
        tracks.map((track) =>
          library.updateTrack(track.id, {
            ...(tags.trim()
              ? {
                  tags: [
                    ...new Set([
                      ...track.tags,
                      ...tags
                        .split(",")
                        .map((tag) => tag.trim())
                        .filter(Boolean),
                    ]),
                  ],
                }
              : {}),
            ...(genre.trim() ? { genre: genre.trim() } : {}),
            ...(rating ? { rating: Number(rating) } : {}),
            ...(favorite ? { favorite: favorite === "yes" } : {}),
            ...(applyColor ? { color } : {}),
          }),
        ),
      );
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="library-modal-shade" onClick={onClose}>
      <section
        className="track-editor"
        role="dialog"
        aria-modal="true"
        aria-label="Bulk track preparation"
        onClick={(e) => e.stopPropagation()}
      >
        <header>
          <div>
            <span className="library-eyebrow">BULK PREPARATION</span>
            <h2>Prepare {tracks.length} selected tracks</h2>
          </div>
          <button aria-label="Close bulk preparation" onClick={onClose}>
            <X size={18} />
          </button>
        </header>
        <div className="editor-fields">
          <label>
            Append tags, comma separated
            <input
              value={tags}
              onChange={(e) => setTags(e.target.value)}
              placeholder="Warmup, selected"
            />
          </label>
          <label>
            Set genre
            <input
              value={genre}
              onChange={(e) => setGenre(e.target.value)}
              placeholder="Leave unchanged"
            />
          </label>
          <label>
            Set rating
            <select value={rating} onChange={(e) => setRating(e.target.value)}>
              <option value="">Leave unchanged</option>
              <option value="0">Unrated</option>
              {[1, 2, 3, 4, 5].map((value) => (
                <option key={value} value={value}>
                  {value} stars
                </option>
              ))}
            </select>
          </label>
          <label>
            Favorite status
            <select
              value={favorite}
              onChange={(e) => setFavorite(e.target.value)}
            >
              <option value="">Leave unchanged</option>
              <option value="yes">Favorite</option>
              <option value="no">Not favorite</option>
            </select>
          </label>
          <label className="smart-favorite">
            <input
              type="checkbox"
              checked={applyColor}
              onChange={(e) => setApplyColor(e.target.checked)}
            />{" "}
            Apply track color
          </label>
          <label>
            Color
            <input
              type="color"
              value={color}
              onChange={(e) => setColor(e.target.value)}
            />
          </label>
        </div>
        <p className="editor-note">
          Only the fields you set are updated. Existing tags are retained. Cues,
          loops and beatgrids stay attached to their own tracks.
        </p>
        {error && <p role="alert">{error}</p>}
        <footer>
          <button onClick={onClose}>Cancel</button>
          <button
            className="library-primary"
            disabled={busy}
            onClick={() => void save()}
          >
            {busy ? "Saving…" : `Save ${tracks.length} tracks`}
          </button>
        </footer>
      </section>
    </div>
  );
}

export function Library({
  onLoad,
  onImport,
  expanded = false,
  selectedTrackId,
  onSelect,
}: LibraryProps) {
  const snapshot = useSyncExternalStore(library.subscribe, library.getSnapshot);
  const [query, setQuery] = useState(""),
    [section, setSection] = useState("all"),
    [sort, setSort] = useState<SortKey>("added"),
    [ascending, setAscending] = useState(false);
  const [selected, setSelected] = useState(""),
    [menu, setMenu] = useState<string | null>(null),
    [editing, setEditing] = useState<Track | null>(null),
    [filters, setFilters] = useState(false);
  const [bpmMin, setBpmMin] = useState(""),
    [bpmMax, setBpmMax] = useState(""),
    [minRating, setMinRating] = useState(0),
    [scrollTop, setScrollTop] = useState(0),
    [uiError, setUiError] = useState("");
  const [smartEditor, setSmartEditor] = useState<Playlist | null | false>(
      false,
    ),
    [harmonicOpen, setHarmonicOpen] = useState(false),
    [harmonicKey, setHarmonicKey] = useState(""),
    [matchKeys, setMatchKeys] = useState(false),
    [columns, setColumns] = useState(readColumns);
  const [selection, setSelection] = useState<Set<string>>(() => new Set()),
    [bulkEditor, setBulkEditor] = useState(false),
    [playlistReport, setPlaylistReport] = useState<PlaylistImportReport | null>(
      null,
    );
  const [searchHistory, setSearchHistory] = useState<string[]>(() => {
    try {
      const saved = JSON.parse(
        localStorage.getItem("deckroom-search-history") || "[]",
      );
      return Array.isArray(saved)
        ? saved.filter((value) => typeof value === "string").slice(0, 12)
        : [];
    } catch {
      return [];
    }
  });
  const selectionAnchor = useRef("");
  const [queue, setQueue] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem("deckroom-queue") || "[]");
    } catch {
      return [];
    }
  });
  const fileInput = useRef<HTMLInputElement>(null),
    restoreInput = useRef<HTMLInputElement>(null),
    relinkInput = useRef<HTMLInputElement>(null),
    playlistInput = useRef<HTMLInputElement>(null),
    relinkId = useRef(""),
    scrollRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    void library.init().catch(() => {});
  }, []);
  useEffect(() => {
    localStorage.setItem("deckroom-queue", JSON.stringify(queue));
  }, [queue]);
  useEffect(() => {
    localStorage.setItem("deckroom-library-columns", JSON.stringify(columns));
  }, [columns]);
  useEffect(() => {
    localStorage.setItem(
      "deckroom-search-history",
      JSON.stringify(searchHistory),
    );
  }, [searchHistory]);
  useEffect(() => {
    setSelection((current) => {
      const retained = new Set(
        [...current].filter((id) =>
          snapshot.tracks.some((track) => track.id === id),
        ),
      );
      return retained.size === current.size ? current : retained;
    });
  }, [snapshot.tracks]);
  useEffect(() => {
    setScrollTop(0);
    if (scrollRef.current) scrollRef.current.scrollTop = 0;
  }, [
    query,
    section,
    bpmMin,
    bpmMax,
    minRating,
    sort,
    ascending,
    harmonicKey,
    matchKeys,
  ]);
  useEffect(() => {
    if (!menu) return;
    const close = () => setMenu(null);
    window.addEventListener("click", close);
    return () => window.removeEventListener("click", close);
  }, [menu]);
  const run = (operation: Promise<unknown>) =>
    void operation.catch((e) =>
      setUiError(e instanceof Error ? e.message : String(e)),
    );
  const filtered = useMemo(() => {
    const playlist = snapshot.playlists.find((p) => p.id === section),
      search = query.toLowerCase().trim();
    return snapshot.tracks
      .filter((track) => {
        if (
          (section === "favorites" && !track.favorite) ||
          (section === "history" && !track.lastPlayed) ||
          (section === "queue" && !queue.includes(track.id)) ||
          (playlist && !matchesPlaylist(track, playlist))
        )
          return false;
        if (
          search &&
          ![
            track.title,
            track.artist,
            track.album,
            track.genre,
            track.comments,
            ...track.tags,
          ]
            .join(" ")
            .toLowerCase()
            .includes(search)
        )
          return false;
        if (
          (bpmMin && (track.bpm === null || track.bpm < Number(bpmMin))) ||
          (bpmMax && (track.bpm === null || track.bpm > Number(bpmMax))) ||
          track.rating < minRating
        )
          return false;
        if (
          matchKeys &&
          harmonicKey &&
          !compatibleKeys(harmonicKey).includes(
            track.camelot?.toUpperCase() || "",
          )
        )
          return false;
        return true;
      })
      .sort((a, b) => {
        if (section === "queue")
          return queue.indexOf(a.id) - queue.indexOf(b.id);
        if (playlist && !playlist.smart && sort === "added")
          return (
            playlist.trackIds.indexOf(a.id) - playlist.trackIds.indexOf(b.id)
          );
        if (section === "history" && sort === "added")
          return (b.lastPlayed || 0) - (a.lastPlayed || 0);
        const av = a[sort] ?? "",
          bv = b[sort] ?? "",
          comparison =
            typeof av === "number" && typeof bv === "number"
              ? av - bv
              : String(av).localeCompare(String(bv), undefined, {
                  numeric: true,
                });
        return ascending ? comparison : -comparison;
      });
  }, [
    snapshot.tracks,
    snapshot.playlists,
    query,
    section,
    queue,
    bpmMin,
    bpmMax,
    minRating,
    sort,
    ascending,
    harmonicKey,
    matchKeys,
  ]);
  const selectedId = selectedTrackId || selected,
    selectedTrack = snapshot.tracks.find((t) => t.id === selectedId),
    menuTrack = snapshot.tracks.find((t) => t.id === menu),
    playlist = snapshot.playlists.find((p) => p.id === section);
  const selectedTracks = snapshot.tracks.filter((track) =>
    selection.has(track.id),
  );
  const select = (
    track: Track,
    modifiers?: { shiftKey?: boolean; metaKey?: boolean; ctrlKey?: boolean },
  ) => {
    const additive = modifiers?.metaKey || modifiers?.ctrlKey;
    if (modifiers?.shiftKey && selectionAnchor.current) {
      const first = filtered.findIndex((t) => t.id === selectionAnchor.current),
        last = filtered.findIndex((t) => t.id === track.id);
      if (first >= 0 && last >= 0)
        setSelection(
          (current) =>
            new Set([
              ...(additive ? current : []),
              ...filtered
                .slice(Math.min(first, last), Math.max(first, last) + 1)
                .map((t) => t.id),
            ]),
        );
    } else if (additive) {
      setSelection((current) => {
        const next = new Set(current);
        next.has(track.id) ? next.delete(track.id) : next.add(track.id);
        return next;
      });
      selectionAnchor.current = track.id;
    } else {
      setSelection(new Set([track.id]));
      selectionAnchor.current = track.id;
    }
    setSelected(track.id);
    onSelect?.(track.id);
  };
  const rememberSearch = () => {
    const value = query.trim();
    if (value.length > 1)
      setSearchHistory((previous) =>
        [value, ...previous.filter((item) => item !== value)].slice(0, 12),
      );
  };
  const navigateLibrary = (event: React.KeyboardEvent) => {
    if ((event.target as HTMLElement).closest("button,input,select,textarea"))
      return;
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "a") {
      event.preventDefault();
      event.stopPropagation();
      setSelection(new Set(filtered.map((t) => t.id)));
      return;
    }
    if (event.key === "Escape") {
      setSelection(new Set());
      return;
    }
    if (
      !["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key) ||
      !filtered.length
    )
      return;
    event.preventDefault();
    event.stopPropagation();
    const current = filtered.findIndex((t) => t.id === selectedId),
      next =
        event.key === "Home"
          ? 0
          : event.key === "End"
            ? filtered.length - 1
            : Math.max(
                0,
                Math.min(
                  filtered.length - 1,
                  current + (event.key === "ArrowDown" ? 1 : -1),
                ),
              );
    const track = filtered[next];
    select(track, { shiftKey: event.shiftKey });
    if (scrollRef.current) {
      const top = next * 35 + 24;
      if (top < scrollRef.current.scrollTop)
        scrollRef.current.scrollTop = Math.max(0, top - 24);
      else if (
        top + 35 >
        scrollRef.current.scrollTop + scrollRef.current.clientHeight
      )
        scrollRef.current.scrollTop = top + 35 - scrollRef.current.clientHeight;
    }
    requestAnimationFrame(() =>
      scrollRef.current
        ?.querySelector<HTMLElement>(
          `[data-track-id="${CSS.escape(track.id)}"]`,
        )
        ?.focus({ preventScroll: true }),
    );
  };
  const sortBy = (key: SortKey) => {
    if (sort === key) setAscending(!ascending);
    else {
      setSort(key);
      setAscending(true);
    }
  };
  const toggleQueue = (id: string) =>
    setQueue((q) => (q.includes(id) ? q.filter((t) => t !== id) : [...q, id]));
  const newPlaylist = () => {
    const name = window.prompt("Playlist name");
    if (name?.trim())
      run(library.createPlaylist(name).then((p) => setSection(p.id)));
  };
  const header = (key: SortKey, label: string) => (
    <button onClick={() => sortBy(key)}>
      {label}
      {sort === key &&
        (ascending ? <ArrowUp size={10} /> : <ArrowDown size={10} />)}
    </button>
  );
  const suggestions = useMemo(
    () =>
      snapshot.tracks
        .filter(
          (t) =>
            t.id !== selectedId &&
            compatibleKeys(harmonicKey).includes(
              t.camelot?.toUpperCase() || "",
            ),
        )
        .sort(
          (a, b) =>
            Math.abs((a.bpm || 0) - (selectedTrack?.bpm || 0)) -
            Math.abs((b.bpm || 0) - (selectedTrack?.bpm || 0)),
        )
        .slice(0, 3),
    [snapshot.tracks, harmonicKey, selectedId, selectedTrack],
  );
  const resizeColumn = (event: React.PointerEvent, id: ColumnId) => {
    event.preventDefault();
    event.stopPropagation();
    const startX = event.clientX,
      startWidth = columns.find((c) => c.id === id)!.width;
    const move = (e: PointerEvent) =>
      setColumns((current) =>
        current.map((c) =>
          c.id === id
            ? {
                ...c,
                width: Math.max(
                  id === "title" ? 120 : 30,
                  Math.min(600, startWidth + e.clientX - startX),
                ),
              }
            : c,
        ),
      );
    const stop = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", stop);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", stop, { once: true });
  };
  const columnHeader = (id: ColumnId) => {
    switch (id) {
      case "favorite":
        return <Heart size={11} />;
      case "title":
        return header("title", "TRACK TITLE");
      case "artist":
        return header("artist", "ARTIST");
      case "bpm":
        return header("bpm", "BPM");
      case "key":
        return header("camelot", "KEY");
      case "duration":
        return header("duration", "TIME");
      case "wave":
        return "PREVIEW";
      case "genre":
        return "GENRE";
      case "rating":
        return header("rating", "RATING");
      default:
        return null;
    }
  };
  const columnCell = (track: Track, id: ColumnId) => {
    switch (id) {
      case "favorite":
        return (
          <button
            className={`library-heart ${track.favorite ? "is-favorite" : ""}`}
            aria-label={`${track.favorite ? "Unfavorite" : "Favorite"} ${track.title}`}
            onClick={(e) => {
              e.stopPropagation();
              run(library.updateTrack(track.id, { favorite: !track.favorite }));
            }}
          >
            <Heart size={12} fill={track.favorite ? "currentColor" : "none"} />
          </button>
        );
      case "title":
        return (
          <div className="library-track-title">
            <span className="library-art" style={{ borderColor: track.color }}>
              {track.artwork ? (
                <img src={track.artwork} alt="" />
              ) : (
                <Disc3 size={15} style={{ color: track.color }} />
              )}
            </span>
            <span>
              <strong>{track.title}</strong>
              {track.demo && <small>ORIGINAL DEMO</small>}
            </span>
            {queue.includes(track.id) && (
              <ListMusic className="queue-indicator" size={11} />
            )}
          </div>
        );
      case "artist":
        return <span className="library-artist">{track.artist}</span>;
      case "bpm":
        return (
          <span
            className="library-number"
            title={confidence(track.bpmConfidence)}
          >
            {track.bpm ? track.bpm.toFixed(1) : "—"}
            {track.bpm && track.bpmConfidence < 0.5 && (
              <span className="analysis-uncertain">~</span>
            )}
          </span>
        );
      case "key":
        return (
          <span
            className="library-key"
            title={`${track.key || "Unavailable"} · ${confidence(track.keyConfidence)}`}
          >
            {track.camelot || "—"}
          </span>
        );
      case "duration":
        return (
          <span className="library-number library-duration">
            {formatTime(track.duration)}
          </span>
        );
      case "wave":
        return <MiniWave track={track} />;
      case "genre":
        return <span className="library-genre">{track.genre || "—"}</span>;
      case "rating":
        return (
          <div className="library-rating">
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                title={`Rate ${n} stars`}
                aria-label={`Rate ${track.title} ${n} stars`}
                className={track.rating >= n ? "filled" : ""}
                onClick={(e) => {
                  e.stopPropagation();
                  run(
                    library.updateTrack(track.id, {
                      rating: track.rating === n ? 0 : n,
                    }),
                  );
                }}
              >
                <Star size={10} fill="currentColor" />
              </button>
            ))}
          </div>
        );
      case "actions":
        return (
          <button
            aria-label={`Actions for ${track.title}`}
            className="library-more"
            onClick={(e) => {
              e.stopPropagation();
              select(track);
              setMenu(menu === track.id ? null : track.id);
            }}
          >
            <MoreHorizontal size={15} />
          </button>
        );
    }
  };
  const rowHeight = 35,
    visibleCount = expanded ? 22 : 12,
    start = Math.max(0, Math.floor(scrollTop / rowHeight) - 3),
    end = Math.min(filtered.length, start + visibleCount);
  return (
    <section
      className={`library-panel ${expanded ? "library-expanded" : ""}`}
      aria-label="Music library"
    >
      <div className="library-topline">
        <div className="library-title">
          <LibraryIcon size={15} />
          <strong>COLLECTION</strong>
          <span>{snapshot.tracks.length} TRACKS</span>
        </div>
        <div className="library-top-actions">
          <button
            title="Export full library, metadata and audio (up to 128 MB audio)"
            disabled={snapshot.loading}
            onClick={() => run(library.exportBackup())}
          >
            <Download size={13} />
            <span>BACKUP</span>
          </button>
          <button
            title="Export preparation data without audio, for larger libraries"
            disabled={snapshot.loading}
            onClick={() => run(library.exportBackup(false))}
          >
            <SlidersHorizontal size={13} />
            <span>METADATA</span>
          </button>
          <button
            title="Merge a DECKROOM library backup"
            disabled={snapshot.loading}
            onClick={() => restoreInput.current?.click()}
          >
            <Upload size={13} />
            <span>RESTORE</span>
          </button>
          <button
            className="library-import"
            disabled={snapshot.loading}
            onClick={() => (onImport ? onImport() : fileInput.current?.click())}
          >
            <Plus size={14} /> IMPORT TRACKS
          </button>
        </div>
      </div>
      <div className="library-body">
        <aside className="library-sidebar">
          <button
            className={section === "all" ? "active" : ""}
            onClick={() => setSection("all")}
          >
            <Music2 size={13} /> All tracks{" "}
            <span>{snapshot.tracks.length}</span>
          </button>
          <button
            className={section === "favorites" ? "active" : ""}
            onClick={() => setSection("favorites")}
          >
            <Heart size={13} /> Favorites{" "}
            <span>{snapshot.tracks.filter((t) => t.favorite).length}</span>
          </button>
          <button
            className={section === "queue" ? "active" : ""}
            onClick={() => setSection("queue")}
          >
            <ListMusic size={13} /> Prepare queue{" "}
            <span>
              {
                queue.filter((id) => snapshot.tracks.some((t) => t.id === id))
                  .length
              }
            </span>
          </button>
          <button
            className={section === "history" ? "active" : ""}
            onClick={() => setSection("history")}
          >
            <Clock3 size={13} /> History
          </button>
          <div className="library-side-heading">
            PLAYLISTS
            <div>
              <button
                aria-label="Import M3U or PLS playlist"
                title="Import local playlist references"
                onClick={() => playlistInput.current?.click()}
              >
                <Upload size={12} />
              </button>
              <button
                aria-label="Create smart playlist"
                title="Create smart playlist"
                onClick={() => setSmartEditor(null)}
              >
                <SlidersHorizontal size={12} />
              </button>
              <button aria-label="Create playlist" onClick={newPlaylist}>
                <Plus size={13} />
              </button>
            </div>
          </div>
          <div className="library-playlists">
            {snapshot.playlists.map((p) => (
              <button
                className={section === p.id ? "active" : ""}
                key={p.id}
                onClick={() => setSection(p.id)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  const multiple = e.dataTransfer.getData(
                    "application/deckroom-tracks",
                  );
                  if (multiple) {
                    try {
                      const ids = JSON.parse(multiple);
                      if (Array.isArray(ids)) {
                        run(
                          Promise.all(
                            ids
                              .filter(
                                (id) =>
                                  typeof id === "string" &&
                                  snapshot.tracks.some(
                                    (track) => track.id === id,
                                  ),
                              )
                              .map((id) => library.addToPlaylist(p.id, id)),
                          ),
                        );
                        return;
                      }
                    } catch {}
                  }
                  const id = e.dataTransfer.getData(
                    "application/deckroom-track",
                  );
                  if (id) run(library.addToPlaylist(p.id, id));
                }}
              >
                <>
                  {p.smart ? (
                    <SlidersHorizontal size={12} />
                  ) : (
                    <Folder size={12} />
                  )}
                </>
                <span className="playlist-name">{p.name}</span>
                <span>
                  {p.smart
                    ? snapshot.tracks.filter((t) => matchesPlaylist(t, p))
                        .length
                    : p.trackIds.length}
                </span>
              </button>
            ))}
          </div>
        </aside>
        <div className="library-main">
          <div className="library-toolbar">
            <label className="library-search">
              <Search size={13} />
              <input
                aria-label="Search music library"
                placeholder="Search tracks, artists, tags…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                list="deckroom-search-history"
                title="Press Enter to save a recent search"
                onBlur={rememberSearch}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    rememberSearch();
                  }
                }}
              />
              <datalist id="deckroom-search-history">
                {searchHistory.map((value) => (
                  <option key={value} value={value} />
                ))}
              </datalist>
              {query && (
                <button aria-label="Clear search" onClick={() => setQuery("")}>
                  <X size={12} />
                </button>
              )}
            </label>
            <button
              className={filters ? "active" : ""}
              aria-label="Toggle track filters"
              title="BPM and rating filters"
              onClick={() => setFilters(!filters)}
            >
              <SlidersHorizontal size={13} />
            </button>
            <button
              className={harmonicOpen ? "active" : ""}
              aria-label="Toggle harmonic mixing assistant"
              title="Harmonic mixing wheel and compatible tracks"
              onClick={() => {
                setHarmonicOpen(!harmonicOpen);
                if (!harmonicKey && selectedTrack?.camelot)
                  setHarmonicKey(selectedTrack.camelot);
              }}
            >
              <Disc3 size={14} />
            </button>
            <span className="library-toolbar-divider" />
            {playlist ? (
              <>
                <span className="library-crate-name">{playlist.name}</span>
                {playlist.smart && (
                  <button
                    title="Edit smart playlist rules"
                    onClick={() => setSmartEditor(playlist)}
                  >
                    <SlidersHorizontal size={12} />
                  </button>
                )}
                <button
                  title="Rename playlist"
                  onClick={() => {
                    const name = window.prompt(
                      "Rename playlist",
                      playlist.name,
                    );
                    if (name) run(library.renamePlaylist(playlist.id, name));
                  }}
                >
                  Rename
                </button>
                <button
                  title="Delete this playlist; tracks are kept"
                  onClick={() => {
                    run(library.deletePlaylist(playlist.id));
                    setSection("all");
                  }}
                >
                  <X size={12} />
                </button>
              </>
            ) : (
              <span className="library-collection-label">
                {section === "all"
                  ? "Local collection"
                  : section === "favorites"
                    ? "Favorite tracks"
                    : section === "queue"
                      ? "Preparation queue"
                      : "Recently played"}
              </span>
            )}
            <div className="library-load-buttons">
              <span>LOAD TO</span>
              {(["A", "B", "C", "D"] as DeckId[]).map((deck) => (
                <button
                  key={deck}
                  className={`load-${deck.toLowerCase()}`}
                  disabled={!selectedTrack}
                  aria-label={`Load selected track to deck ${deck}`}
                  onClick={() => selectedTrack && onLoad(deck, selectedTrack)}
                >
                  {deck}
                </button>
              ))}
            </div>
          </div>
          {selectedTracks.length > 1 && (
            <div
              className="library-selection-bar"
              role="group"
              aria-label="Bulk selection actions"
            >
              <strong>{selectedTracks.length} selected</strong>
              <button onClick={() => setBulkEditor(true)}>Prepare</button>
              <button
                onClick={() =>
                  setQueue((current) => [
                    ...new Set([
                      ...current,
                      ...selectedTracks.map((track) => track.id),
                    ]),
                  ])
                }
              >
                Add to queue
              </button>
              <button
                onClick={() =>
                  run(
                    Promise.all(
                      selectedTracks.map((track) =>
                        library.updateTrack(track.id, { favorite: true }),
                      ),
                    ),
                  )
                }
              >
                <Heart size={11} /> Favorite
              </button>
              <select
                aria-label="Add selected tracks to playlist"
                value=""
                onChange={(event) => {
                  const id = event.target.value;
                  if (id)
                    run(
                      Promise.all(
                        selectedTracks.map((track) =>
                          library.addToPlaylist(id, track.id),
                        ),
                      ),
                    );
                }}
              >
                <option value="">Add to playlist…</option>
                {snapshot.playlists
                  .filter((p) => !p.smart)
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
              </select>
              <button
                onClick={() => {
                  const name = window.prompt(
                    "New playlist for selected tracks",
                  );
                  if (name?.trim())
                    run(
                      library.createPlaylist(name).then(async (playlist) => {
                        await Promise.all(
                          selectedTracks.map((track) =>
                            library.addToPlaylist(playlist.id, track.id),
                          ),
                        );
                        setSection(playlist.id);
                      }),
                    );
                }}
              >
                New playlist
              </button>
              <button
                title="Remove selected tracks and their audio"
                onClick={() => {
                  if (
                    window.confirm(
                      `Remove ${selectedTracks.length} selected tracks and their audio from the library?`,
                    )
                  )
                    run(
                      (async () => {
                        for (const track of selectedTracks)
                          await library.removeTrack(track.id);
                        setSelection(new Set());
                      })(),
                    );
                }}
              >
                Remove
              </button>
              <button
                aria-label="Clear track selection"
                onClick={() => setSelection(new Set())}
              >
                <X size={12} />
              </button>
            </div>
          )}
          {filters && (
            <div className="library-filterbar">
              <label>
                BPM
                <input
                  aria-label="Minimum BPM"
                  type="number"
                  placeholder="Min"
                  value={bpmMin}
                  onChange={(e) => setBpmMin(e.target.value)}
                />
                <span>–</span>
                <input
                  aria-label="Maximum BPM"
                  type="number"
                  placeholder="Max"
                  value={bpmMax}
                  onChange={(e) => setBpmMax(e.target.value)}
                />
              </label>
              <label>
                RATING
                <select
                  aria-label="Minimum rating"
                  value={minRating}
                  onChange={(e) => setMinRating(Number(e.target.value))}
                >
                  <option value="0">Any</option>
                  {[1, 2, 3, 4, 5].map((n) => (
                    <option key={n} value={n}>
                      {n}+ stars
                    </option>
                  ))}
                </select>
              </label>
              <button
                onClick={() => {
                  setBpmMin("");
                  setBpmMax("");
                  setMinRating(0);
                }}
              >
                Reset
              </button>
              <button
                title="Reset saved column widths and order"
                onClick={() => setColumns(defaultColumns)}
              >
                Reset columns
              </button>
              <button
                disabled={!searchHistory.length}
                onClick={() => setSearchHistory([])}
              >
                Clear recent searches
              </button>
            </div>
          )}
          {harmonicOpen && (
            <div className="library-harmonic-panel">
              <HarmonicWheel value={harmonicKey} onChange={setHarmonicKey} />
              <div className="harmonic-reference">
                <strong>HARMONIC MIXING</strong>
                <span>
                  {harmonicKey
                    ? `${harmonicKey} → ${compatibleKeys(harmonicKey).join(" · ")}`
                    : "Choose a reference key on the wheel."}
                </span>
                <button
                  disabled={!selectedTrack?.camelot}
                  onClick={() =>
                    selectedTrack?.camelot &&
                    setHarmonicKey(selectedTrack.camelot)
                  }
                >
                  Use selected track
                  {selectedTrack?.camelot ? ` · ${selectedTrack.camelot}` : ""}
                </button>
                <label>
                  <input
                    type="checkbox"
                    disabled={!harmonicKey}
                    checked={matchKeys}
                    onChange={(e) => setMatchKeys(e.target.checked)}
                  />{" "}
                  Filter compatible keys
                </label>
                <small>
                  Key estimates may be uncertain. Listen before mixing.
                </small>
              </div>
              <div className="harmonic-suggestions">
                <span>COMPATIBLE TRACKS · NEAREST TEMPO</span>
                {suggestions.length ? (
                  suggestions.map((track) => (
                    <button key={track.id} onClick={() => select(track)}>
                      <strong>{track.title}</strong>
                      <span>
                        {track.camelot} · {track.bpm?.toFixed(1) || "—"} BPM
                      </span>
                      <small>{confidence(track.keyConfidence)}</small>
                    </button>
                  ))
                ) : (
                  <p>
                    {harmonicKey
                      ? "No compatible tracks in this collection."
                      : "Select a key to see suggestions from your music."}
                  </p>
                )}
              </div>
              <button
                className="harmonic-close"
                aria-label="Close harmonic mixing assistant"
                onClick={() => {
                  setHarmonicOpen(false);
                  setMatchKeys(false);
                }}
              >
                <X size={12} />
              </button>
            </div>
          )}
          <div
            className="library-table-scroll"
            ref={scrollRef}
            tabIndex={0}
            aria-label="Track table. Arrow keys navigate, Shift selects a range, Command or Control A selects all filtered tracks."
            onKeyDown={navigateLibrary}
            onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)}
            onDragOver={(e) => {
              if (e.dataTransfer.types.includes("Files")) e.preventDefault();
            }}
            onDrop={(e) => {
              if (e.dataTransfer.files.length) {
                e.preventDefault();
                run(library.importFiles(e.dataTransfer.files));
              }
            }}
          >
            <table
              className="library-table"
              style={{ minWidth: columns.reduce((sum, c) => sum + c.width, 0) }}
            >
              <colgroup>
                {columns.map((c) => (
                  <col
                    key={c.id}
                    className={columnClass(c.id)}
                    style={{ width: c.width }}
                  />
                ))}
              </colgroup>
              <thead>
                <tr>
                  {columns.map((column) => (
                    <th
                      key={column.id}
                      className={columnClass(column.id)}
                      data-column={column.id}
                      draggable
                      title="Drag to reorder columns. Drag the right edge to resize."
                      onDragStart={(e) => {
                        e.dataTransfer.setData(
                          "application/deckroom-column",
                          column.id,
                        );
                        e.dataTransfer.effectAllowed = "move";
                      }}
                      onDragOver={(e) => {
                        if (
                          e.dataTransfer.types.includes(
                            "application/deckroom-column",
                          )
                        )
                          e.preventDefault();
                      }}
                      onDrop={(e) => {
                        const id = e.dataTransfer.getData(
                          "application/deckroom-column",
                        );
                        if (!id) return;
                        e.preventDefault();
                        setColumns((current) => {
                          const source = current.find((c) => c.id === id);
                          if (!source) return current;
                          const next = current.filter((c) => c.id !== id);
                          next.splice(
                            next.findIndex((c) => c.id === column.id),
                            0,
                            source,
                          );
                          return next;
                        });
                      }}
                    >
                      {columnHeader(column.id)}
                      <span
                        className="library-column-resizer"
                        role="separator"
                        aria-label={`Resize ${column.id} column`}
                        aria-orientation="vertical"
                        onPointerDown={(e) => resizeColumn(e, column.id)}
                        onDoubleClick={() =>
                          setColumns((current) =>
                            current.map((c) =>
                              c.id === column.id
                                ? defaultColumns.find((d) => d.id === c.id)!
                                : c,
                            ),
                          )
                        }
                      />
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {start > 0 && (
                  <tr aria-hidden="true">
                    <td
                      colSpan={10}
                      style={{ height: start * rowHeight, padding: 0 }}
                    />
                  </tr>
                )}
                {filtered.slice(start, end).map((track) => (
                  <tr
                    key={track.id}
                    className={`${selectedId === track.id ? "selected" : ""} ${selection.has(track.id) ? "multi-selected" : ""}`}
                    data-track-id={track.id}
                    aria-selected={selection.has(track.id)}
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.setData(
                        "application/deckroom-track",
                        track.id,
                      );
                      e.dataTransfer.effectAllowed = "copy";
                      e.dataTransfer.setData(
                        "application/deckroom-tracks",
                        JSON.stringify(
                          selection.has(track.id) ? [...selection] : [track.id],
                        ),
                      );
                      if (!selection.has(track.id)) select(track);
                    }}
                    onClick={(event) => select(track, event)}
                    onDoubleClick={() => onLoad("A", track)}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      if (!selection.has(track.id)) select(track);
                      setMenu(track.id);
                    }}
                    tabIndex={0}
                    aria-label={`${track.title}, ${track.artist}, ${track.bpm || "unknown"} BPM`}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        select(track);
                        onLoad("A", track);
                      }
                      if (e.key === " ") {
                        e.preventDefault();
                        e.stopPropagation();
                        select(track, { shiftKey: e.shiftKey, metaKey: true });
                      }
                    }}
                  >
                    {columns.map((column) => (
                      <td key={column.id} className={columnClass(column.id)}>
                        {columnCell(track, column.id)}
                      </td>
                    ))}
                  </tr>
                ))}
                {end < filtered.length && (
                  <tr aria-hidden="true">
                    <td
                      colSpan={10}
                      style={{
                        height: (filtered.length - end) * rowHeight,
                        padding: 0,
                      }}
                    />
                  </tr>
                )}
              </tbody>
            </table>
            {!filtered.length && (
              <div className="library-empty">
                <Music2 size={24} />
                <strong>
                  {snapshot.tracks.length
                    ? "No matching tracks"
                    : "Your booth. Your collection."}
                </strong>
                <span>
                  {snapshot.tracks.length
                    ? "Try another search or choose a different playlist."
                    : "Drop your audio here or import tracks to build your library."}
                </span>
                {!snapshot.tracks.length && (
                  <button
                    disabled={snapshot.loading}
                    onClick={() => run(library.loadDemos())}
                  >
                    {snapshot.loading
                      ? snapshot.progress
                      : "Load original demo tracks"}
                    <ChevronRight size={13} />
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
      <footer className="library-footer">
        <span className={snapshot.loading ? "library-progress" : ""}>
          <span className="library-status-dot" />
          {snapshot.loading
            ? snapshot.progress
            : `${filtered.length} tracks · ${formatTime(filtered.reduce((sum, t) => sum + t.duration, 0))} total`}
        </span>
        <span>
          LOCAL STORAGE <b>IndexedDB</b>
          <span className="library-footer-hint">
            Drag tracks to a deck · Double-click loads A
          </span>
        </span>
      </footer>
      {(snapshot.error || uiError) && (
        <div className="library-error" role="alert">
          <span>{snapshot.error || uiError}</span>
          <button
            aria-label="Dismiss library error"
            onClick={() => {
              library.clearError();
              setUiError("");
            }}
          >
            <X size={14} />
          </button>
        </div>
      )}
      {menuTrack && (
        <div
          className="library-track-menu"
          role="menu"
          onClick={(e) => e.stopPropagation()}
        >
          <header>
            {menuTrack.title}
            <button
              aria-label="Close track actions"
              onClick={() => setMenu(null)}
            >
              <X size={12} />
            </button>
          </header>
          <div className="library-menu-decks">
            {(["A", "B", "C", "D"] as DeckId[]).map((deck) => (
              <button
                key={deck}
                onClick={() => {
                  onLoad(deck, menuTrack);
                  setMenu(null);
                }}
              >
                LOAD {deck}
              </button>
            ))}
          </div>
          <button
            onClick={() => {
              setEditing(menuTrack);
              setMenu(null);
            }}
          >
            <SlidersHorizontal size={13} /> Edit metadata, beatgrid & cues
          </button>
          <button
            onClick={() => {
              toggleQueue(menuTrack.id);
              setMenu(null);
            }}
          >
            <ListMusic size={13} />
            {queue.includes(menuTrack.id)
              ? "Remove from queue"
              : "Add to preparation queue"}
          </button>
          <label>
            Add to playlist
            <select
              aria-label="Add selected track to playlist"
              value=""
              onChange={(e) => {
                if (e.target.value)
                  run(library.addToPlaylist(e.target.value, menuTrack.id));
                setMenu(null);
              }}
            >
              <option value="">Choose playlist…</option>
              {snapshot.playlists
                .filter((p) => !p.smart)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
            </select>
          </label>
          {playlist && !playlist.smart && (
            <button
              onClick={() => {
                run(library.removeFromPlaylist(playlist.id, menuTrack.id));
                setMenu(null);
              }}
            >
              Remove from this playlist
            </button>
          )}
          <button
            onClick={() => {
              relinkId.current = menuTrack.id;
              relinkInput.current?.click();
              setMenu(null);
            }}
          >
            <Upload size={13} /> Relink original audio file
          </button>
          <button
            className="library-remove"
            onClick={() => {
              if (
                window.confirm(
                  `Remove “${menuTrack.title}” and its audio from the local library?`,
                )
              ) {
                run(library.removeTrack(menuTrack.id));
                setMenu(null);
              }
            }}
          >
            Remove from library
          </button>
        </div>
      )}
      {smartEditor !== false && (
        <SmartPlaylistEditor
          playlist={smartEditor}
          onClose={() => setSmartEditor(false)}
          onSaved={setSection}
        />
      )}
      {bulkEditor && (
        <BulkPreparation
          tracks={selectedTracks}
          onClose={() => setBulkEditor(false)}
        />
      )}
      {playlistReport && (
        <div
          className="library-modal-shade"
          onClick={() => setPlaylistReport(null)}
        >
          <section
            className="track-editor playlist-import-report"
            role="dialog"
            aria-modal="true"
            aria-label="Playlist import report"
            onClick={(e) => e.stopPropagation()}
          >
            <header>
              <div>
                <span className="library-eyebrow">LOCAL PLAYLIST IMPORT</span>
                <h2>{playlistReport.name}</h2>
              </div>
              <button
                aria-label="Close playlist import report"
                onClick={() => setPlaylistReport(null)}
              >
                <X size={18} />
              </button>
            </header>
            <div className="playlist-report-content">
              <strong>
                {playlistReport.trackIds.length} matched ·{" "}
                {playlistReport.unresolved.length} unresolved ·{" "}
                {playlistReport.duplicates} duplicate references skipped
              </strong>
              <p>
                Resolved {playlistReport.trackIds.length} of{" "}
                {playlistReport.total} references using audio already imported
                into this collection. No remote audio was fetched or local file
                paths opened.
              </p>
              {playlistReport.unresolved.length > 0 && (
                <label>
                  Unresolved references
                  <textarea
                    aria-label="Unresolved playlist references"
                    readOnly
                    rows={Math.min(
                      10,
                      Math.max(4, playlistReport.unresolved.length * 2),
                    )}
                    value={playlistReport.unresolved
                      .map((item) => `${item.reference}\n${item.reason}`)
                      .join("\n\n")}
                  />
                </label>
              )}
            </div>
            <footer>
              <button
                className="library-primary"
                onClick={() => setPlaylistReport(null)}
              >
                Done
              </button>
            </footer>
          </section>
        </div>
      )}
      {editing && (
        <TrackEditor track={editing} onClose={() => setEditing(null)} />
      )}
      <input
        ref={playlistInput}
        type="file"
        accept=".m3u,.m3u8,.pls"
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file)
            run(
              library.importPlaylist(file).then((result) => {
                setPlaylistReport(result);
                setSection(result.playlist.id);
              }),
            );
          event.target.value = "";
        }}
      />
      <input
        ref={relinkInput}
        type="file"
        accept="audio/*,.flac,.aiff,.aif,.m4a,.opus"
        hidden
        onChange={(e) => {
          if (e.target.files?.[0])
            run(library.relinkTrack(relinkId.current, e.target.files[0]));
          e.target.value = "";
        }}
      />
      <input
        ref={fileInput}
        type="file"
        accept="audio/*,.flac,.aiff,.aif,.m4a,.opus"
        multiple
        hidden
        onChange={(e) => {
          if (e.target.files) run(library.importFiles(e.target.files));
          e.target.value = "";
        }}
      />
      <input
        ref={restoreInput}
        type="file"
        accept=".json,application/json"
        hidden
        onChange={(e) => {
          if (e.target.files?.[0]) run(library.importBackup(e.target.files[0]));
          e.target.value = "";
        }}
      />
    </section>
  );
}
