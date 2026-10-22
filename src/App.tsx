import { useCallback, useEffect, useRef, useState } from "react";
import {
  AudioLines,
  Upload,
  Settings2,
  Maximize,
  Disc3,
  PanelsTopLeft,
  LibraryBig,
  Grid2X2,
  Circle,
  Headphones,
  X,
  ChevronDown,
  Keyboard,
  Zap,
  PanelBottomClose,
  PanelBottomOpen,
  Music2,
} from "lucide-react";
import { engine } from "./audio/engine";
import { library } from "./library/library";
import { useEngine, useLibrary, usePreference } from "./state/hooks";
import { actions, defaultKeys } from "./state/controls";
import { readLocal, time } from "./utils/format";
import { DECK_IDS } from "./types";
import type { DeckId, LayoutMode, Track } from "./types";
import { Deck } from "./components/Deck";
import { Mixer } from "./components/Mixer";
import { Library } from "./components/Library";
import { Settings } from "./components/Settings";
import { FirstLaunch } from "./components/FirstLaunch";
import { Waveform } from "./components/Waveform";
import {
  RecordPanel,
  SamplerPanel,
  AutomixPanel,
} from "./components/PerformanceTools";
import "./styles.css";
export default function App() {
  const s = useEngine(),
    l = useLibrary();
  const [mode, setMode] = usePreference<LayoutMode>("layout", "club");
  const [focus, setFocus] = useState<DeckId>("A");
  const [settings, setSettings] = useState(false);
  const [panel, setPanel] = useState<"sampler" | "record" | "automix" | null>(
    null,
  );
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<string>();
  const [showLibrary, setShowLibrary] = usePreference("showLibrary", true);
  const [keys, setKeys] = useState(() => readLocal("keys", defaultKeys));
  const [sessionSeconds, setSessionSeconds] = useState(0);
  const [practice, setPractice] = useState(() => readLocal("practice", false));
  const [equipmentScale, setEquipmentScale] = usePreference(
    "equipmentScale",
    100,
  );
  const input = useRef<HTMLInputElement>(null),
    folderInput = useRef<HTMLInputElement>(null),
    lastPersist = useRef<Record<string, string>>({}),
    loadTokens = useRef<Record<DeckId, number>>({ A: 0, B: 0, C: 0, D: 0 });
  const report = useCallback(
    (message: string) => setError(message.replace(/^Error:\s*/, "")),
    [],
  );
  useEffect(() => {
    const listener = (event: Event) =>
      report((event as CustomEvent<string>).detail);
    window.addEventListener("deckroom:error", listener);
    return () => window.removeEventListener("deckroom:error", listener);
  }, [report]);
  useEffect(() => {
    void library.init().catch((e) => report(String(e)));
  }, [report]);
  useEffect(() => {
    if (!s.ready) return;
    const timer = setInterval(() => setSessionSeconds((v) => v + 1), 1000);
    return () => clearInterval(timer);
  }, [s.ready]);
  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      const state = engine.getSnapshot();
      if (
        state.recording !== "inactive" ||
        DECK_IDS.some((id) => state.decks[id].playing)
      ) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, []);
  const load = useCallback(async (id: DeckId, track: Track) => {
    const d = engine.getSnapshot().decks[id];
    if (d.playing && readLocal("protect", true))
      throw new Error(
        `Deck ${id} is playing. Pause it before loading, or turn off deck protection in Settings.`,
      );
    const token = ++loadTokens.current[id];
    await engine.init();
    const buffer = await library.getBuffer(track.id);
    if (token !== loadTokens.current[id]) return;
    await engine.loadDeck(id, track, buffer);
    setSelected(track.id);
  }, []);
  const loadSafe = useCallback(
    (id: DeckId, track: Track) => {
      void load(id, track).catch((e) => report(String(e)));
    },
    [load, report],
  );
  const loadById = useCallback(
    (id: DeckId, trackId: string) => {
      const t = library.getSnapshot().tracks.find((t) => t.id === trackId);
      if (t) loadSafe(id, t);
    },
    [loadSafe],
  );
  const importFiles = useCallback(
    async (files: FileList | File[], id?: DeckId) => {
      try {
        const imported = await library.importFiles(files);
        if (id && imported[0]) await load(id, imported[0]);
      } catch (e) {
        report(String(e));
      }
    },
    [load, report],
  );
  const demos = async () => {
    await engine.init();
    const tracks = await library.loadDemos();
    if (tracks[0] && !engine.getSnapshot().decks.A.playing)
      await load("A", tracks[0]);
    if (tracks[1] && !engine.getSnapshot().decks.B.playing)
      await load("B", tracks[1]);
  };
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (
        e.defaultPrevented ||
        e.repeat ||
        settings ||
        e.metaKey ||
        e.ctrlKey ||
        e.altKey
      )
        return;
      const target = e.target as HTMLElement;
      if (
        target.closest(
          'input,textarea,select,[contenteditable="true"],[role="dialog"]',
        )
      )
        return;
      if (e.shiftKey && /^Digit[1-4]$/.test(e.code) && selected) {
        e.preventDefault();
        loadById(DECK_IDS[Number(e.code.slice(-1)) - 1], selected);
        return;
      }
      const actionId = Object.keys(keys).find((id) => keys[id] === e.code);
      if (actionId) {
        e.preventDefault();
        const a = actions.find((a) => a.id === actionId);
        if (!a) return;
        void engine
          .init()
          .then(() => a.run())
          .catch((e) => report(String(e)));
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [keys, settings, selected, loadById, report]);
  const performanceSignature = JSON.stringify(
    DECK_IDS.map((id) => ({
      trackId: s.decks[id].trackId,
      hotCues: s.decks[id].hotCues,
      cue: s.decks[id].cue,
    })),
  );
  useEffect(() => {
    const timer = setTimeout(() => {
      for (const id of DECK_IDS) {
        const d = s.decks[id];
        if (!d.trackId) continue;
        const data = JSON.stringify({ hotCues: d.hotCues, cue: d.cue });
        if (lastPersist.current[id] !== data) {
          lastPersist.current[id] = data;
          void library
            .updateTrack(d.trackId, { hotCues: d.hotCues, cue: d.cue })
            .catch((e) => report(String(e)));
        }
      }
    }, 350);
    return () => clearTimeout(timer);
  }, [performanceSignature, report]);
  const lastPlayed = useRef<Record<string, string>>({});
  useEffect(() => {
    for (const id of DECK_IDS) {
      const d = s.decks[id];
      if (!d.trackId) {
        delete lastPlayed.current[id];
        continue;
      }
      if (d.playing && lastPlayed.current[id] !== d.trackId) {
        lastPlayed.current[id] = d.trackId;
        const track = library
          .getSnapshot()
          .tracks.find((t) => t.id === d.trackId);
        if (track)
          void library
            .updateTrack(track.id, {
              playCount: track.playCount + 1,
              lastPlayed: Date.now(),
            })
            .catch((e) => report(String(e)));
      }
    }
  }, [s.decks, report]);
  const deck = (id: DeckId, compact = false) => (
    <Deck
      key={id}
      id={id}
      track={l.tracks.find((t) => t.id === s.decks[id].trackId)}
      onLoad={loadById}
      onImport={(d, files) => void importFiles(files, d)}
      onFocus={(id) => {
        setFocus(id);
        setMode("focus");
      }}
      compact={compact}
    />
  );
  const visible =
    mode === "four"
      ? DECK_IDS
      : mode === "focus"
        ? [focus]
        : (["A", "B"] as DeckId[]);
  const fullscreen = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else
      void document.documentElement
        .requestFullscreen()
        .catch((e) => report(String(e)));
  };
  const statusError = error || s.error || l.error;
  return (
    <div
      className={`app mode-${mode}`}
      style={
        { "--equipment-scale": equipmentScale / 100 } as React.CSSProperties
      }
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes("Files")) e.preventDefault();
      }}
      onDrop={(e) => {
        if (e.defaultPrevented) return;
        if (e.dataTransfer.files.length) {
          e.preventDefault();
          void importFiles(e.dataTransfer.files);
        }
      }}
    >
      <header className="app-header">
        <a
          className="brand"
          href="#"
          onClick={(e) => {
            e.preventDefault();
            setMode("club");
          }}
          aria-label="DECKROOM home"
        >
          <div className="brand-symbol">
            <span />
            <span />
            <span />
          </div>
          <span>
            DECKROOM<b>PROFESSIONAL DJ WORKSTATION</b>
          </span>
        </a>
        <div className="header-session">
          <span className="session-dot" /> LOCAL SESSION{" "}
          <span className="header-divider" />{" "}
          <span className="session-time">{time(sessionSeconds)}</span>
        </div>
        <div className="header-actions">
          <button
            className={`record-top ${s.recording !== "inactive" ? "is-recording" : ""}`}
            onClick={() => setPanel(panel === "record" ? null : "record")}
          >
            <Circle
              size={11}
              fill={s.recording !== "inactive" ? "currentColor" : "none"}
            />
            <span>
              {s.recording !== "inactive" ? time(s.recordingSeconds) : "REC"}
            </span>
          </button>
          <button
            className="icon-button"
            title="Keyboard & preferences"
            aria-label="Open keyboard and preferences"
            onClick={() => setSettings(true)}
          >
            <Keyboard size={17} />
          </button>
          <button
            className="icon-button"
            title="Fullscreen"
            aria-label="Toggle fullscreen"
            onClick={fullscreen}
          >
            <Maximize size={16} />
          </button>
          <button
            className="icon-button"
            title="Settings"
            aria-label="Open settings"
            onClick={() => setSettings(true)}
          >
            <Settings2 size={17} />
          </button>
          <button
            className={`audio-status ${s.contextState === "running" ? "online" : ""}`}
            onClick={() =>
              s.contextState === "stalled"
                ? setSettings(true)
                : void engine.init().catch((e) => report(String(e)))
            }
          >
            <span className="status-dot" />
            {s.contextState === "running"
              ? "AUDIO ONLINE"
              : s.contextState === "stalled"
                ? "CHECK OUTPUT"
                : "ENABLE AUDIO"}
          </button>
        </div>
      </header>
      <nav className="workspace-nav" aria-label="Workspace modes">
        <div className="mode-tabs">
          {(
            [
              ["club", Disc3, "CLUB"],
              ["performance", AudioLines, "PERFORMANCE"],
              ["four", PanelsTopLeft, "4 DECKS"],
              ["library", LibraryBig, "LIBRARY"],
            ] as const
          ).map(([id, Icon, label]) => (
            <button
              key={id}
              className={mode === id ? "selected" : ""}
              onClick={() => setMode(id)}
            >
              <Icon size={13} />
              {label}
            </button>
          ))}
          {mode === "focus" && (
            <button className="selected" onClick={() => setMode("club")}>
              FOCUS {focus} <X size={12} />
            </button>
          )}
        </div>
        <div className="workspace-actions">
          <button
            className={panel === "sampler" ? "selected" : ""}
            onClick={() => setPanel(panel === "sampler" ? null : "sampler")}
          >
            <Grid2X2 size={13} /> SAMPLER
          </button>
          <button
            className={panel === "automix" ? "selected" : ""}
            onClick={() => setPanel(panel === "automix" ? null : "automix")}
          >
            <Zap size={12} /> AUTOMIX
          </button>
          <span className="nav-separator" />
          <button
            className="import-button"
            onClick={() => input.current?.click()}
          >
            <Upload size={13} /> IMPORT MUSIC
          </button>
          <button
            className="folder-button"
            title="Import a music folder"
            aria-label="Import music folder"
            onClick={() => folderInput.current?.click()}
          >
            <ChevronDown size={12} />
          </button>
        </div>
      </nav>
      <input
        ref={input}
        data-testid="music-file-input"
        type="file"
        accept="audio/*,.flac,.aiff,.aif,.m4a,.wav,.mp3,.ogg"
        multiple
        hidden
        onChange={(e) => {
          if (e.target.files) void importFiles(e.target.files);
          e.target.value = "";
        }}
      />
      <input
        ref={folderInput}
        type="file"
        multiple
        hidden
        {...({
          webkitdirectory: "",
          directory: "",
        } as React.InputHTMLAttributes<HTMLInputElement>)}
        onChange={(e) => {
          if (e.target.files) void importFiles(e.target.files);
          e.target.value = "";
        }}
      />
      {statusError && (
        <div className="error-banner" role="alert">
          <span>{statusError}</span>
          <button
            aria-label="Dismiss error"
            onClick={() => {
              setError(null);
              engine.clearError();
              library.clearError();
            }}
          >
            <X size={14} />
          </button>
        </div>
      )}
      {l.loading && (
        <div className="analysis-progress" role="status">
          <span className="progress-pulse" />
          {l.progress || "Preparing your library…"}
        </div>
      )}
      <main>
        <FirstLaunch
          audioReady={s.ready && s.contextState === "running"}
          onActivate={() => engine.init()}
          onImport={async (files) => {
            await library.importFiles(files);
          }}
          onWorkspace={setMode}
          onDemo={demos}
          defaultWorkspace={mode === "four" ? "four" : "club"}
        />
        {mode !== "library" && (
          <>
            <div className="booth-caption">
              <span>
                <span className="status-dot" />{" "}
                {mode === "four"
                  ? "FOUR DECK PERFORMANCE"
                  : mode === "focus"
                    ? `DECK ${focus} PREPARATION`
                    : "THE BOOTH"}{" "}
                <b> / </b> {s.masterDeck} IS MASTER
              </span>
              <div>
                <button
                  className="demo-button"
                  disabled={l.loading}
                  onClick={() => void demos().catch((e) => report(String(e)))}
                >
                  <Music2 size={12} /> Load original demo tracks
                </button>
                <select
                  aria-label="Equipment density"
                  value={equipmentScale}
                  onChange={(e) => setEquipmentScale(Number(e.target.value))}
                >
                  <option value={90}>COMPACT</option>
                  <option value={100}>STANDARD</option>
                  <option value={110}>LARGE</option>
                </select>
                <button
                  title="Toggle library"
                  aria-label="Toggle library panel"
                  onClick={() => setShowLibrary(!showLibrary)}
                >
                  {showLibrary ? (
                    <PanelBottomClose size={13} />
                  ) : (
                    <PanelBottomOpen size={13} />
                  )}
                </button>
              </div>
            </div>
            {(mode === "performance" || mode === "four") && (
              <div className="stacked-waveforms">
                {visible.map((id) => (
                  <div key={id}>
                    <span style={{ color: `var(--deck-${id.toLowerCase()})` }}>
                      {id}
                    </span>
                    <Waveform
                      id={id}
                      track={l.tracks.find((t) => t.id === s.decks[id].trackId)}
                      height={52}
                      zoom={1}
                    />
                    <b>
                      {s.decks[id].trackId ? s.decks[id].bpm.toFixed(2) : "—"}
                    </b>
                  </div>
                ))}
              </div>
            )}
            {mode === "focus" ? (
              <div className="focus-layout">
                {deck(focus)}
                <aside className="focus-guide">
                  <span className="eyebrow">PREPARE WITH INTENTION</span>
                  <h2>The next great transition starts here.</h2>
                  <p>
                    Set your first downbeat, check the BPM and mark the moments
                    you want to return to. Preparation stays with the track in
                    your local library.
                  </p>
                  <div className="focus-deck-tabs">
                    {DECK_IDS.map((id) => (
                      <button
                        key={id}
                        className={id === focus ? "selected" : ""}
                        onClick={() => setFocus(id)}
                      >
                        DECK {id}
                      </button>
                    ))}
                  </div>
                  <dl>
                    <dt>Hot cues</dt>
                    <dd>
                      Tap an empty pad to store the current position. Tap a
                      saved pad to trigger it. Right-click to edit its name,
                      color or position.
                    </dd>
                    <dt>Beatgrid</dt>
                    <dd>
                      Use the grid editor below the deck. Align the first beat,
                      correct half/double BPM, then turn on quantize.
                    </dd>
                    <dt>Jog wheel</dt>
                    <dd>
                      Drag the platter to scratch in vinyl mode, or turn vinyl
                      off to nudge the tempo for manual beatmatching.
                    </dd>
                  </dl>
                </aside>
              </div>
            ) : (
              <div className={`booth ${mode === "four" ? "four-booth" : ""}`}>
                <div className="deck-stack">
                  {deck("A", mode === "performance" || mode === "four")}
                  {mode === "four" && deck("C", true)}
                </div>
                <Mixer onSettings={() => setSettings(true)} />
                <div className="deck-stack">
                  {deck("B", mode === "performance" || mode === "four")}
                  {mode === "four" && deck("D", true)}
                </div>
              </div>
            )}
            {practice && (
              <div className="practice-hint">
                <Headphones size={14} />
                <b>PRACTICE</b>
                <span>
                  Load a track, set its cue, then use headphone CUE to prepare
                  the next deck. Match tempo before blending. Start with small
                  EQ changes.
                </span>
                <button
                  aria-label="Hide practice hint"
                  onClick={() => setPractice(false)}
                >
                  <X size={12} />
                </button>
              </div>
            )}
          </>
        )}
        {panel === "record" && (
          <RecordPanel onError={report} onClose={() => setPanel(null)} />
        )}{" "}
        {panel === "sampler" && (
          <SamplerPanel onError={report} onClose={() => setPanel(null)} />
        )}{" "}
        {panel === "automix" && (
          <AutomixPanel
            onLoad={load}
            onError={report}
            onClose={() => setPanel(null)}
          />
        )}
        {(showLibrary || mode === "library") && (
          <Library
            onLoad={loadSafe}
            onImport={() => input.current?.click()}
            expanded={mode === "library"}
            selectedTrackId={selected}
            onSelect={setSelected}
          />
        )}
      </main>
      <footer className="status-bar">
        <span>
          <span
            className={`status-dot ${s.contextState === "running" ? "" : "off"}`}
          />
          {s.ready
            ? `${(s.sampleRate / 1000).toFixed(1)} kHz · ${s.latency ? (s.latency * 1000).toFixed(1) + " ms" : "interactive"} · WEB AUDIO`
            : "AUDIO STANDBY · CLICK ENABLE AUDIO"}
        </span>
        <span>
          {l.tracks.length} TRACKS <i /> AUDIO STORED ON THIS DEVICE
        </span>
        <span className="footer-tip">
          SPACE: DECK A <i /> L: DECK B <i /> SHIFT 1–4: LOAD SELECTED
        </span>
        <span className="footer-brand">
          DECKROOM <b>01</b>
        </span>
      </footer>
      {settings && (
        <Settings
          onClose={() => {
            setSettings(false);
            setPractice(readLocal("practice", false));
          }}
          onError={report}
          onKeysChange={() => setKeys(readLocal("keys", defaultKeys))}
        />
      )}
    </div>
  );
}
