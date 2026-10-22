import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { createPortal } from "react-dom";
import {
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Disc3,
  Expand,
  FolderOpen,
  Grid2X2,
  Music2,
  Pause,
  Play,
  RotateCcw,
  X,
} from "lucide-react";
import { engine } from "../audio/engine";
import { library } from "../library/library";
import { useEngine } from "../state/hooks";
import type { CuePoint, DeckId, DeckState, Track } from "../types";
import { Fader } from "./Fader";
import { Waveform } from "./Waveform";
import "./deck.css";

const COLORS: Record<DeckId, string> = {
  A: "#edb35d",
  B: "#79adc5",
  C: "#b79bd7",
  D: "#a6bc7d",
};
const CUE_COLORS = [
  "#e9a45f",
  "#80b9d1",
  "#ba99cd",
  "#9dc988",
  "#d68e91",
  "#c5c378",
  "#83c4b3",
  "#c3a88b",
];
const LOOP_SIZES = [
  1 / 32,
  1 / 16,
  1 / 8,
  1 / 4,
  1 / 2,
  1,
  2,
  4,
  8,
  16,
  32,
  64,
];
function time(seconds: number, hundredths = false) {
  const s = Math.abs(seconds);
  return `${Math.floor(s / 60)
    .toString()
    .padStart(2, "0")}:${Math.floor(s % 60)
    .toString()
    .padStart(2, "0")}${
    hundredths
      ? `.${Math.floor((s % 1) * 100)
          .toString()
          .padStart(2, "0")}`
      : ""
  }`;
}
function beatsLabel(n: number) {
  return n < 1 ? `1/${Math.round(1 / n)}` : `${n}`;
}
export interface DeckProps {
  id: DeckId;
  track?: Track;
  onLoad: (id: DeckId, trackId: string) => void;
  onImport: (id: DeckId, files: FileList) => void;
  onFocus?: (id: DeckId) => void;
  compact?: boolean;
}

export function Deck({
  id,
  track,
  onLoad,
  onImport,
  onFocus,
  compact = false,
}: DeckProps) {
  const snapshot = useEngine();
  const state = useSyncExternalStore(
    engine.subscribe,
    () => engine.getSnapshot().decks[id],
  );
  const input = useRef<HTMLInputElement>(null);
  const wheel = useRef<HTMLDivElement>(null);
  const spindle = useRef<HTMLDivElement>(null);
  const drag = useRef<{ angle: number; at: number } | null>(null);
  const roll = useRef<{ slip: boolean; loop: DeckState["loop"] } | null>(null);
  const suppressLoopClick = useRef(false);
  const [over, setOver] = useState(false);
  const [bank, setBank] = useState(0);
  const [remaining, setRemaining] = useState(true);
  const [jump, setJump] = useState(4);
  const [editing, setEditing] = useState<"grid" | "cues" | "loops" | null>(
    null,
  );
  const [cueIndex, setCueIndex] = useState(0);
  const [error, setError] = useState("");
  const [tension, setTension] = useState(1);
  const [dragging, setDragging] = useState(false);
  const loaded = Boolean(track && state.trackId);
  const position = state.position;
  useEffect(() => {
    let frame = 0;
    const spin = () => {
      if (spindle.current)
        spindle.current.style.transform = `rotate(${(engine.getPosition(id) / 1.8) * 360}deg)`;
      frame = requestAnimationFrame(spin);
    };
    spin();
    return () => cancelAnimationFrame(frame);
  }, [id]);
  useEffect(() => {
    if (!editing) return;
    const listener = (e: KeyboardEvent) => {
      if (e.key === "Escape") setEditing(null);
    };
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, [editing]);
  useEffect(() => {
    setError("");
    setEditing(null);
  }, [track?.id]);

  const persist = (changes: Partial<Track>) => {
    if (track)
      void library
        .updateTrack(track.id, changes)
        .catch((reason: unknown) =>
          setError(`Could not save: ${String(reason)}`),
        );
  };
  const hotCue = (index: number, remove = false) => {
    if (!loaded) return;
    const exists = Boolean(state.hotCues[index]);
    engine.hotCue(id, index, remove ? "delete" : exists ? "trigger" : "set");
    if (remove || !exists)
      persist({ hotCues: [...engine.getSnapshot().decks[id].hotCues] });
  };
  const updateCue = (index: number, updates: Partial<CuePoint>) => {
    const cues = [...engine.getSnapshot().decks[id].hotCues];
    const current = cues[index];
    if (!current) return;
    cues[index] = { ...current, ...updates };
    engine.setHotCues(id, cues);
    persist({ hotCues: cues });
  };
  const applyGrid = (bpm: number, offset = state.gridOffset) => {
    const valid = Math.min(300, Math.max(30, bpm));
    engine.setBeatgrid(id, valid, offset);
    persist({ bpm: valid, gridOffset: offset, bpmConfidence: 1 });
  };
  const jogAngle = (event: ReactPointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    return Math.atan2(
      event.clientY - box.top - box.height / 2,
      event.clientX - box.left - box.width / 2,
    );
  };
  const jogEnd = () => {
    if (drag.current) engine.jogEnd(id);
    drag.current = null;
    setDragging(false);
  };
  const setLoopSize = (direction: number) => {
    const index = LOOP_SIZES.indexOf(state.loopBeats);
    const next =
      LOOP_SIZES[
        Math.max(
          0,
          Math.min(LOOP_SIZES.length - 1, (index < 0 ? 7 : index) + direction),
        )
      ];
    if (state.loop?.active) engine.setLoop(id, next);
    else engine.setDeck(id, { loopBeats: next });
  };
  const setCue = () => {
    engine.setCue(id);
    persist({ cue: engine.getSnapshot().decks[id].cue });
  };
  const saveLoop = () => {
    if (!track || !state.loop) return;
    persist({
      savedLoops: [
        ...track.savedLoops,
        {
          start: state.loop.start,
          end: state.loop.end,
          label: `${beatsLabel(state.loopBeats)} beat loop ${track.savedLoops.length + 1}`,
        },
      ],
    });
  };
  const stop = () => {
    engine.pause(id, true);
    engine.seek(id, state.cue);
  };
  const releaseRoll = () => {
    const original = roll.current;
    if (!original) return;
    engine.exitLoop(id);
    engine.setDeck(id, { slip: original.slip });
    if (original.loop?.active)
      engine.setLoopRange(id, original.loop.start, original.loop.end);
    roll.current = null;
  };
  return (
    <section
      className={`deck chassis deck-${id.toLowerCase()} ${compact ? "deck-compact" : ""} ${over ? "drag-over" : ""}`}
      aria-label={`Deck ${id}`}
      style={{ "--deck-color": COLORS[id] } as CSSProperties}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        const trackId =
          e.dataTransfer.getData("application/deckroom-track") ||
          e.dataTransfer.getData("text/plain");
        if (e.dataTransfer.files.length) onImport(id, e.dataTransfer.files);
        else if (trackId) onLoad(id, trackId);
      }}
    >
      <div className="deck-topline">
        <div className="deck-identity">
          <span className="deck-letter">{id}</span>
          <span>
            DECK <b>{id}</b>
          </span>
          <span
            className={`tiny-led ${state.playing ? "green" : loaded ? "amber" : ""}`}
          />
        </div>
        <span className="deck-model">DR · 3000</span>
        <div className="deck-top-actions">
          <button
            title={`Import audio to deck ${id}`}
            aria-label={`Load deck ${id}`}
            onClick={() => input.current?.click()}
          >
            <FolderOpen size={13} />
          </button>
          <button
            title="Unload paused deck"
            aria-label={`Unload deck ${id}`}
            disabled={!loaded || state.playing}
            onClick={() => engine.unloadDeck(id)}
          >
            <X size={12} />
          </button>
          <button
            title="Prepare beatgrid, cues and loops"
            aria-label={`Prepare deck ${id}`}
            disabled={!loaded}
            onClick={() => setEditing("grid")}
          >
            <Grid2X2 size={12} />
          </button>
          {onFocus && (
            <button
              title="Focus deck"
              aria-label={`Focus deck ${id}`}
              onClick={() => onFocus(id)}
            >
              <Expand size={12} />
            </button>
          )}
        </div>
      </div>
      <input
        ref={input}
        hidden
        type="file"
        accept="audio/*,.mp3,.wav,.flac,.aiff,.aif,.m4a,.ogg,.opus"
        multiple
        onChange={(e) => {
          if (e.target.files?.length) onImport(id, e.target.files);
          e.target.value = "";
        }}
      />
      <div className="deck-screen">
        <div className="deck-track">
          <div className="track-artwork">
            {track?.artwork ? (
              <img src={track.artwork} alt="" />
            ) : (
              <Music2 size={17} />
            )}
          </div>
          <div className="track-heading">
            <span className="screen-eyebrow">
              {state.loading
                ? "LOADING AUDIO"
                : loaded
                  ? `${track?.demo ? "ORIGINAL SESSION" : "LOCAL COLLECTION"}  /  ${track?.genre || "AUDIO"}`
                  : "LOCAL COLLECTION"}
            </span>
            <h2 title={track?.title}>{track?.title || "No track loaded"}</h2>
            <p>
              {track?.artist || "Drop a track here or load from your library"}
            </p>
          </div>
          <div className="screen-state">
            <span className={state.quantize ? "is-on" : ""}>QUANTIZE</span>
            <span className={state.keyLock ? "is-on" : ""}>MASTER TEMPO</span>
          </div>
        </div>
        <div className="deck-readouts">
          <button
            className="time-readout"
            onClick={() => setRemaining((v) => !v)}
            title="Toggle remaining / elapsed time"
          >
            <span className="screen-eyebrow">
              {remaining ? "REMAIN" : "ELAPSED"}
            </span>
            <strong>
              {remaining && "−"}
              {time(remaining ? state.duration - position : position, true)}
            </strong>
          </button>
          <div className="key-readout">
            <span className="screen-eyebrow">KEY</span>
            <strong>{track?.camelot || track?.key || "—"}</strong>
          </div>
          <div className="tempo-readout">
            <span className="screen-eyebrow">BPM</span>
            <strong>
              {loaded && track?.bpm
                ? (state.originalBpm * state.rate).toFixed(2)
                : "—"}
            </strong>
            <small>
              {(state.rate - 1) * 100 >= 0 ? "+" : ""}
              {((state.rate - 1) * 100).toFixed(2)} %
            </small>
          </div>
        </div>
        <Waveform id={id} track={track} height={75} />
        <Waveform id={id} track={track} overview height={27} />
        <div className="screen-bottom">
          <span>
            {track
              ? `${track.bpm ? track.bpm.toFixed(1) : "—"} ORIGINAL BPM`
              : "AUDIO FILES STAY ON THIS DEVICE"}
          </span>
          <span>
            {loaded
              ? `${time(state.duration)} / ${track?.key || "KEY —"}`
              : "USB / LOCAL"}
          </span>
        </div>
      </div>
      <div className="hotcue-heading">
        <span className="hardware-label">HOT CUE</span>
        <span>SHIFT + CLICK TO CLEAR · RIGHT CLICK TO EDIT</span>
        <button
          onClick={() => setBank((v) => (v === 0 ? 1 : 0))}
          title="Switch hot cue bank"
        >
          {bank === 0 ? "A—H" : "I—P"}
        </button>
      </div>
      <div className="hotcue-pads">
        {Array.from({ length: 8 }, (_, slot) => {
          const index = slot + bank * 8,
            cue = state.hotCues[index];
          return (
            <button
              className={`hotcue-pad ${cue ? "is-set" : ""}`}
              key={index}
              disabled={!loaded}
              style={
                {
                  "--cue-color": cue?.color || CUE_COLORS[slot],
                } as CSSProperties
              }
              title={`${String.fromCharCode(65 + index)} ${cue ? `${cue.label} · ${time(cue.position)}` : "Set at current position"}`}
              aria-label={`Deck ${id} hot cue ${String.fromCharCode(65 + index)}${cue ? ` ${cue.label}` : " set"}`}
              onClick={(e) => hotCue(index, e.shiftKey)}
              onContextMenu={(e) => {
                e.preventDefault();
                setCueIndex(index);
                setEditing("cues");
              }}
            >
              <span>{String.fromCharCode(65 + index)}</span>
              <small>{cue?.label || "—"}</small>
            </button>
          );
        })}
      </div>
      <div className="deck-loop-strip">
        <div className="loop-manual">
          <span className="hardware-label">LOOP</span>
          <div>
            <button
              className={`hardware-button ${state.loop && !state.loop.active ? "amber-text" : ""}`}
              disabled={!loaded}
              onClick={() => engine.loopIn(id)}
              title="Set loop start"
            >
              IN
            </button>
            <button
              className="hardware-button"
              disabled={!loaded}
              onClick={() => engine.loopOut(id)}
              title="Set loop end"
            >
              OUT
            </button>
            <button
              className={`hardware-button ${state.loop?.active ? "active-amber" : ""}`}
              disabled={!loaded || !state.loop}
              onClick={() =>
                state.loop?.active ? engine.exitLoop(id) : engine.reloop(id)
              }
            >
              {state.loop?.active ? "EXIT" : "RELOOP"}
            </button>
          </div>
        </div>
        <div className="loop-auto">
          <span className="hardware-label">BEAT LOOP</span>
          <div>
            <button
              className="hardware-button"
              aria-label={`Deck ${id} halve loop`}
              disabled={!loaded}
              onClick={() => setLoopSize(-1)}
            >
              ½
            </button>
            <button
              className={`hardware-button loop-value ${state.loop?.active ? "active-amber" : ""}`}
              disabled={!loaded}
              title="Activate beat loop · Shift and hold for a loop roll"
              onPointerDown={(e) => {
                if (!e.shiftKey || !loaded) return;
                e.preventDefault();
                e.currentTarget.setPointerCapture(e.pointerId);
                suppressLoopClick.current = true;
                roll.current = { slip: state.slip, loop: state.loop };
                if (state.loop?.active) engine.exitLoop(id);
                engine.setDeck(id, { slip: true });
                engine.setLoop(id, state.loopBeats);
              }}
              onPointerUp={releaseRoll}
              onPointerCancel={() => {
                releaseRoll();
                suppressLoopClick.current = false;
              }}
              onClick={() => {
                if (suppressLoopClick.current) {
                  suppressLoopClick.current = false;
                  return;
                }
                engine.setLoop(id, state.loopBeats);
              }}
            >
              {beatsLabel(state.loopBeats)}
            </button>
            <button
              className="hardware-button"
              aria-label={`Deck ${id} double loop`}
              disabled={!loaded}
              onClick={() => setLoopSize(1)}
            >
              ×2
            </button>
          </div>
        </div>
        <div className="beat-jump">
          <span className="hardware-label">BEAT JUMP</span>
          <div>
            <button
              className="hardware-button"
              disabled={!loaded}
              aria-label={`Deck ${id} jump back`}
              onClick={() => engine.beatJump(id, -jump)}
            >
              <ChevronLeft size={12} />
            </button>
            <button
              className="hardware-button jump-size"
              title="Change beat jump size"
              onClick={() => {
                const sizes = [0.25, 0.5, 1, 2, 4, 8, 16, 32];
                setJump(sizes[(sizes.indexOf(jump) + 1) % sizes.length]);
              }}
            >
              {beatsLabel(jump)}
            </button>
            <button
              className="hardware-button"
              disabled={!loaded}
              aria-label={`Deck ${id} jump forward`}
              onClick={() => engine.beatJump(id, jump)}
            >
              <ChevronRight size={12} />
            </button>
          </div>
        </div>
      </div>
      <div className="deck-mechanics">
        <div className="transport-column">
          <div className="search-controls">
            <span className="hardware-label">SEARCH</span>
            <div>
              <button
                className="hardware-button"
                disabled={!loaded}
                title="Seek back 5 seconds"
                onClick={() => engine.seek(id, engine.getPosition(id) - 5)}
              >
                <ChevronsLeft size={11} />
              </button>
              <button
                className="hardware-button"
                disabled={!loaded}
                title="Seek forward 5 seconds"
                onClick={() => engine.seek(id, engine.getPosition(id) + 5)}
              >
                <ChevronsRight size={11} />
              </button>
            </div>
          </div>
          <button
            className={`hardware-button reverse-button ${state.reverse ? "active-amber" : ""}`}
            disabled={!loaded}
            onClick={() => engine.setDeck(id, { reverse: !state.reverse })}
            title="Reverse playback"
          >
            REV
          </button>
          <button
            className="cue-set"
            disabled={!loaded}
            onClick={setCue}
            title="Save main cue at the current position"
          >
            SET CUE
          </button>
          <button
            className={`transport-button cue-button ${loaded ? "ready" : ""}`}
            disabled={!loaded}
            aria-label={`Deck ${id} cue hold to preview`}
            title="Hold to preview cue; release to return"
            onPointerDown={(e) => {
              e.preventDefault();
              e.currentTarget.setPointerCapture(e.pointerId);
              engine.cueDown(id);
            }}
            onPointerUp={() => engine.cueUp(id)}
            onPointerCancel={() => engine.cueUp(id)}
            onKeyDown={(e) => {
              if ((e.key === " " || e.key === "Enter") && !e.repeat) {
                e.preventDefault();
                engine.cueDown(id);
              }
            }}
            onKeyUp={(e) => {
              if (e.key === " " || e.key === "Enter") {
                e.preventDefault();
                engine.cueUp(id);
              }
            }}
          >
            CUE
          </button>
          <button
            className={`transport-button play-button ${state.playing ? "is-playing" : ""}`}
            disabled={!loaded}
            aria-label={`Deck ${id} ${state.playing ? "pause" : "play"}`}
            onClick={() => engine.togglePlay(id)}
            title={`Play / pause deck ${id}`}
          >
            {state.playing ? (
              <Pause size={18} fill="currentColor" />
            ) : (
              <Play size={19} fill="currentColor" />
            )}
          </button>
        </div>
        <div className="jog-column">
          <div className="jog-top-controls">
            <button
              className={`hardware-button ${state.slip ? "active-blue" : ""}`}
              onClick={() => engine.setDeck(id, { slip: !state.slip })}
              title="Continue the underlying playhead while scratching or looping"
            >
              SLIP
            </button>
            <button
              className={`hardware-button ${state.vinyl ? "active-blue" : ""}`}
              onClick={() => engine.setDeck(id, { vinyl: !state.vinyl })}
              title={
                state.vinyl
                  ? "Vinyl: drag to scratch"
                  : "CDJ: drag to bend pitch"
              }
            >
              {state.vinyl ? "VINYL" : "CDJ"}
            </button>
          </div>
          <div
            ref={wheel}
            className={`jog-wheel ${dragging ? "is-touched" : ""}`}
            role="slider"
            tabIndex={0}
            aria-label={`Deck ${id} jog wheel`}
            aria-valuemin={0}
            aria-valuemax={state.duration}
            aria-valuenow={position}
            title={`${state.vinyl ? "Scratch" : "Pitch bend"} · drag the wheel`}
            onPointerDown={(e) => {
              if (!loaded) return;
              e.preventDefault();
              e.currentTarget.setPointerCapture(e.pointerId);
              drag.current = { angle: jogAngle(e), at: performance.now() };
              setDragging(true);
              engine.jogStart(id);
            }}
            onPointerMove={(e) => {
              if (!drag.current) return;
              const angle = jogAngle(e),
                now = performance.now();
              let delta = angle - drag.current.angle;
              if (delta > Math.PI) delta -= Math.PI * 2;
              if (delta < -Math.PI) delta += Math.PI * 2;
              const seconds = ((delta / (Math.PI * 2)) * 1.8) / tension;
              engine.jogMove(
                id,
                seconds,
                seconds / Math.max(0.008, (now - drag.current.at) / 1000),
              );
              drag.current = { angle, at: now };
            }}
            onPointerUp={jogEnd}
            onPointerCancel={jogEnd}
            onKeyDown={(e) => {
              if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
                e.preventDefault();
                engine.seek(
                  id,
                  engine.getPosition(id) +
                    (e.key === "ArrowLeft" ? -0.02 : 0.02) *
                      (e.shiftKey ? 0.1 : 1),
                );
              }
            }}
          >
            <div className="jog-rim" />
            <div className="jog-platter" />
            <div ref={spindle} className="jog-position">
              <i />
            </div>
            <div className="jog-display">
              <span className="jog-display-state">
                {state.slip
                  ? "SLIP"
                  : state.playing
                    ? "PLAYING"
                    : loaded
                      ? "PAUSED"
                      : "STANDBY"}
              </span>
              {track?.artwork ? (
                <img src={track.artwork} alt="" />
              ) : (
                <Disc3 size={30} strokeWidth={0.65} />
              )}
              <strong>{id}</strong>
              <span className="jog-time">{time(position)}</span>
              <span className="jog-beat">
                {loaded
                  ? `${(Math.floor(Math.max(0, position - state.gridOffset) / (60 / (state.originalBpm || 120))) % 4) + 1} / 4`
                  : "— / —"}
              </span>
            </div>
          </div>
          <div className="jog-bottom-controls">
            <button
              className="jog-tension"
              title="Cycle jog tension"
              onClick={() =>
                setTension((v) => (v === 1 ? 1.6 : v === 1.6 ? 0.65 : 1))
              }
            >
              <span className="hardware-label">JOG FEEL</span>
              <span>
                {tension > 1 ? "HEAVY" : tension < 1 ? "LIGHT" : "NORMAL"}
              </span>
            </button>
            <button
              className="stop-control"
              disabled={!loaded}
              onClick={stop}
              title="Stop and return to cue"
            >
              ■ STOP
            </button>
          </div>
        </div>
        <div className="tempo-column">
          <span className="hardware-label">TEMPO</span>
          <button
            className="tempo-range"
            title="Cycle tempo range"
            onClick={() => {
              const ranges = [6, 10, 16, 100];
              engine.setDeck(id, {
                tempoRange:
                  ranges[
                    (ranges.indexOf(state.tempoRange) + 1) % ranges.length
                  ],
              });
            }}
          >
            {state.tempoRange >= 100 ? "WIDE" : `±${state.tempoRange}%`}
          </button>
          <span className="tempo-direction">−</span>
          <Fader
            label={`Deck ${id} tempo`}
            value={2 - state.rate}
            min={1 - state.tempoRange / 100}
            max={Math.min(1.75, 1 + state.tempoRange / 100)}
            defaultValue={1}
            onChange={(value) => engine.setRate(id, 2 - value)}
          />
          <span className="tempo-direction">+</span>
          <button
            className={`hardware-button mt-button ${state.keyLock ? "active-amber" : ""}`}
            onClick={() => engine.setDeck(id, { keyLock: !state.keyLock })}
            title="Pitch-preserving granular time stretching"
          >
            MT
          </button>
        </div>
      </div>
      <div className="deck-bottom-strip">
        <button
          className={`hardware-button ${state.quantize ? "active-amber" : ""}`}
          onClick={() => engine.setDeck(id, { quantize: !state.quantize })}
          title="Snap cues and loops to the beatgrid"
        >
          QUANTIZE
        </button>
        <div className="deck-status">
          <span className={`tiny-led ${snapshot.ready ? "green" : ""}`} />
          <span>
            {loaded
              ? `${state.loop?.active ? `${beatsLabel(state.loopBeats)} BEAT LOOP` : state.vinyl ? "VINYL MODE" : "CDJ MODE"}`
              : "READY TO LOAD"}
          </span>
        </div>
        <button
          className={`hardware-button master-button ${snapshot.masterDeck === id ? "active-amber" : ""}`}
          onClick={() => engine.setMasterDeck(id)}
          title="Use this deck as the sync tempo master"
        >
          MASTER
        </button>
        <button
          className={`hardware-button sync-button ${state.sync ? "active-blue" : ""}`}
          disabled={!loaded}
          onClick={() =>
            state.sync ? engine.setDeck(id, { sync: false }) : engine.sync(id)
          }
          title="Match master tempo and beat phase"
        >
          SYNC
        </button>
      </div>
      {over && (
        <div className="deck-drop-overlay">
          <FolderOpen size={30} />
          <strong>LOAD DECK {id}</strong>
          <span>Drop audio or a library track</span>
        </div>
      )}
      {error && (
        <div className="deck-error" role="alert">
          {error}
          <button aria-label="Dismiss error" onClick={() => setError("")}>
            <X size={12} />
          </button>
        </div>
      )}
      {editing &&
        track &&
        createPortal(
          <div
            className="deck-editor-backdrop"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setEditing(null);
            }}
          >
            <section
              role="dialog"
              aria-modal="true"
              aria-label={`Prepare ${track.title}`}
              className="deck-editor"
              style={{ "--deck-color": COLORS[id] } as CSSProperties}
            >
              <header>
                <div>
                  <span className="hardware-label">
                    DECK {id} · TRACK PREPARATION
                  </span>
                  <h2>{track.title}</h2>
                </div>
                <button
                  autoFocus
                  aria-label="Close preparation"
                  onClick={() => setEditing(null)}
                >
                  <X size={18} />
                </button>
              </header>
              <nav>
                {(["grid", "cues", "loops"] as const).map((tab) => (
                  <button
                    key={tab}
                    className={editing === tab ? "selected" : ""}
                    onClick={() => setEditing(tab)}
                  >
                    {tab === "grid"
                      ? "BEATGRID"
                      : tab === "cues"
                        ? "HOT CUES"
                        : "SAVED LOOPS"}
                  </button>
                ))}
              </nav>
              <Waveform id={id} track={track} height={120} />
              {editing === "grid" && (
                <div className="grid-editor">
                  <p>
                    Align the first beat with a clear downbeat, then refine the
                    tempo. Changes are saved with this track.
                  </p>
                  <div className="grid-editor-row">
                    <label>
                      BPM{" "}
                      <input
                        aria-label="Beatgrid BPM"
                        type="number"
                        min="30"
                        max="300"
                        step="0.01"
                        value={state.originalBpm}
                        onChange={(e) => {
                          const n = Number(e.target.value);
                          if (n >= 30) applyGrid(n);
                        }}
                      />
                    </label>
                    <button onClick={() => applyGrid(state.originalBpm / 2)}>
                      ½ BPM
                    </button>
                    <button onClick={() => applyGrid(state.originalBpm * 2)}>
                      ×2 BPM
                    </button>
                  </div>
                  <div className="grid-editor-row">
                    <label>
                      GRID OFFSET{" "}
                      <output>{state.gridOffset.toFixed(3)} s</output>
                    </label>
                    <button
                      onClick={() =>
                        applyGrid(state.originalBpm, state.gridOffset - 0.01)
                      }
                    >
                      −10 ms
                    </button>
                    <button
                      onClick={() =>
                        applyGrid(state.originalBpm, state.gridOffset + 0.01)
                      }
                    >
                      +10 ms
                    </button>
                    <button
                      onClick={() =>
                        applyGrid(state.originalBpm, engine.getPosition(id))
                      }
                    >
                      SET DOWNBEAT HERE
                    </button>
                  </div>
                  <div className="grid-editor-row">
                    <label>
                      VINYL START{" "}
                      <input
                        aria-label="Vinyl start time"
                        type="number"
                        min="0"
                        max="4"
                        step="0.1"
                        value={state.startTime}
                        onChange={(e) =>
                          engine.setDeck(id, {
                            startTime: Number(e.target.value),
                          })
                        }
                      />{" "}
                      s
                    </label>
                    <label>
                      STOP{" "}
                      <input
                        aria-label="Vinyl stop time"
                        type="number"
                        min="0"
                        max="4"
                        step="0.1"
                        value={state.stopTime}
                        onChange={(e) =>
                          engine.setDeck(id, {
                            stopTime: Number(e.target.value),
                          })
                        }
                      />{" "}
                      s
                    </label>
                  </div>
                  <div className="grid-editor-row">
                    <label>
                      QUANTIZE{" "}
                      <select
                        aria-label="Quantize beat division"
                        value={state.quantizeDivision}
                        onChange={(e) =>
                          engine.setDeck(id, {
                            quantizeDivision: Number(e.target.value),
                          })
                        }
                      >
                        {[0.03125, 0.0625, 0.125, 0.25, 0.5, 1, 2, 4].map(
                          (v) => (
                            <option key={v} value={v}>
                              {v < 1 ? `1/${1 / v}` : v} beat
                            </option>
                          ),
                        )}
                      </select>
                    </label>
                  </div>
                  <div className="grid-editor-row">
                    <label>
                      KEY SHIFT{" "}
                      <input
                        aria-label="Pitch semitones"
                        disabled={!state.keyLock}
                        title="Enable Master Tempo for independent key shifting"
                        type="number"
                        min="-12"
                        max="12"
                        step="1"
                        value={state.pitch}
                        onChange={(e) =>
                          engine.setDeck(id, { pitch: Number(e.target.value) })
                        }
                      />
                      <span> semitones</span>
                    </label>
                    <button
                      onClick={() => {
                        engine.setRate(id, 1);
                        engine.setDeck(id, { pitch: 0 });
                      }}
                    >
                      <RotateCcw size={13} /> RESET PITCH
                    </button>
                  </div>
                </div>
              )}
              {editing === "cues" && (
                <div className="cue-editor">
                  <div className="cue-editor-tabs">
                    {Array.from({ length: 16 }, (_, i) => (
                      <button
                        key={i}
                        className={cueIndex === i ? "selected" : ""}
                        style={{ color: state.hotCues[i]?.color }}
                        onClick={() => setCueIndex(i)}
                      >
                        {String.fromCharCode(65 + i)}
                      </button>
                    ))}
                  </div>
                  {state.hotCues[cueIndex] ? (
                    <div className="cue-editor-fields">
                      <label>
                        LABEL{" "}
                        <input
                          aria-label="Hot cue label"
                          maxLength={24}
                          value={state.hotCues[cueIndex]?.label || ""}
                          onChange={(e) =>
                            updateCue(cueIndex, { label: e.target.value })
                          }
                        />
                      </label>
                      <label>
                        POSITION{" "}
                        <input
                          aria-label="Hot cue position"
                          type="number"
                          min="0"
                          max={track.duration}
                          step="0.001"
                          value={state.hotCues[cueIndex]?.position.toFixed(3)}
                          onChange={(e) =>
                            updateCue(cueIndex, {
                              position: Math.max(
                                0,
                                Math.min(
                                  track.duration,
                                  Number(e.target.value),
                                ),
                              ),
                            })
                          }
                        />
                      </label>
                      <div className="cue-color-options">
                        {CUE_COLORS.map((color) => (
                          <button
                            key={color}
                            style={{ background: color }}
                            title={`Cue color ${color}`}
                            aria-label={`Cue color ${color}`}
                            onClick={() => updateCue(cueIndex, { color })}
                          />
                        ))}
                      </div>
                      <div className="grid-editor-row">
                        <button onClick={() => hotCue(cueIndex)}>
                          TRIGGER CUE
                        </button>
                        <button
                          className="delete-cue"
                          onClick={() => hotCue(cueIndex, true)}
                        >
                          DELETE CUE
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="cue-empty">
                      <p>Cue {String.fromCharCode(65 + cueIndex)} is empty.</p>
                      <button onClick={() => hotCue(cueIndex)}>
                        SET AT {time(position, true)}
                      </button>
                    </div>
                  )}
                </div>
              )}
              {editing === "loops" && (
                <div className="saved-loops-editor">
                  <div className="grid-editor-row">
                    <button disabled={!state.loop} onClick={saveLoop}>
                      SAVE CURRENT LOOP
                    </button>
                    <button
                      disabled={!state.loop}
                      onClick={() => engine.moveLoop(id, -state.loopBeats)}
                    >
                      ← MOVE LOOP
                    </button>
                    <button
                      disabled={!state.loop}
                      onClick={() => engine.moveLoop(id, state.loopBeats)}
                    >
                      MOVE LOOP →
                    </button>
                  </div>
                  {track.savedLoops.length ? (
                    track.savedLoops.map((loop, i) => (
                      <div key={i} className="saved-loop-row">
                        <input
                          aria-label={`Saved loop ${i + 1} label`}
                          value={loop.label}
                          onChange={(e) => {
                            const loops = [...track.savedLoops];
                            loops[i] = { ...loop, label: e.target.value };
                            persist({ savedLoops: loops });
                          }}
                        />
                        <span>
                          {time(loop.start, true)} — {time(loop.end, true)}
                        </span>
                        <button
                          onClick={() =>
                            engine.setLoopRange(id, loop.start, loop.end)
                          }
                        >
                          LOAD
                        </button>
                        <button
                          title="Delete saved loop"
                          onClick={() =>
                            persist({
                              savedLoops: track.savedLoops.filter(
                                (_, index) => index !== i,
                              ),
                            })
                          }
                        >
                          <X size={13} />
                        </button>
                      </div>
                    ))
                  ) : (
                    <p>
                      Set a loop on the deck, then save it here for your next
                      session.
                    </p>
                  )}
                </div>
              )}
              <footer>
                <span>Changes save automatically to your local library.</span>
                <button onClick={() => setEditing(null)}>DONE</button>
              </footer>
            </section>
          </div>,
          document.body,
        )}
    </section>
  );
}
export default Deck;
