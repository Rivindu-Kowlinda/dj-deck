import { useEffect, useRef, useState, useMemo } from "react";
import { openDB } from "idb";
import {
  Circle,
  Square,
  Pause,
  Play,
  Download,
  Trash2,
  X,
  Plus,
  Music2,
} from "lucide-react";
import { engine } from "../audio/engine";
import { library } from "../library/library";
import { useEngine, useLibrary, usePreference } from "../state/hooks";
import { time, download } from "../utils/format";
import type { DeckId, Recording, Track } from "../types";
type SampleSlot = {
  trackId: string | null;
  volume: number;
  loop: boolean;
  gate: boolean;
  start: number;
  end: number;
  quantize?: boolean;
  route?: number | "master";
};
const blank = (): SampleSlot => ({
  trackId: null,
  volume: 0.7,
  loop: false,
  gate: false,
  start: 0,
  end: 0,
});
const recordingDb = () =>
  openDB("deckroom-recordings", 1, {
    upgrade(db) {
      db.createObjectStore("recordings", { keyPath: "id" });
    },
  });
function RecordingAudio({ blob }: { blob: Blob }) {
  const url = useMemo(() => URL.createObjectURL(blob), [blob]);
  useEffect(() => () => URL.revokeObjectURL(url), [url]);
  return <audio controls src={url} />;
}
export function RecordPanel({
  onError,
  onClose,
}: {
  onError: (s: string) => void;
  onClose: () => void;
}) {
  const s = useEngine();
  const [format, setFormat] = useState<"wav" | "webm">("wav");
  const [name, setName] = useState("Late night session");
  const [recordings, setRecordings] = useState<Recording[]>([]);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    void recordingDb()
      .then((db) => db.getAll("recordings"))
      .then(setRecordings)
      .catch((e) => onError(String(e)));
  }, [onError]);
  const stop = async () => {
    setBusy(true);
    try {
      const result = await engine.stopRecording();
      if (result) {
        result.name = `${name || "DECKROOM session"} ${new Date(result.date).toISOString().slice(0, 16).replace("T", " ")}`;
        setRecordings((r) => [result, ...r]);
        try {
          await (await recordingDb()).put("recordings", result);
        } catch {
          download(result.blob, `${result.name}.${result.format}`);
          onError(
            "Browser storage is full. Your recording was downloaded instead.",
          );
        }
      }
    } catch (e) {
      onError(String(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="tool-panel">
      <header>
        <div>
          <span className="eyebrow">MASTER CAPTURE</span>
          <h2>Record your session</h2>
        </div>
        <button
          className="icon-button"
          aria-label="Close recorder"
          onClick={onClose}
        >
          <X size={18} />
        </button>
      </header>
      <div className="record-workspace">
        <div className="record-control">
          <span
            className={`recording-dot ${s.recording === "recording" ? "recording" : ""}`}
          />
          <strong>{time(s.recordingSeconds)}</strong>
          <span>
            {s.recording === "inactive"
              ? "READY TO RECORD"
              : s.recording.toUpperCase()}
          </span>
        </div>
        <label>
          SESSION NAME
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Name your session"
          />
        </label>
        <label>
          FORMAT
          <select
            disabled={s.recording !== "inactive"}
            value={format}
            onChange={(e) => setFormat(e.target.value as typeof format)}
          >
            <option value="wav">WAV · 16-bit PCM</option>
            {typeof MediaRecorder !== "undefined" &&
              MediaRecorder.isTypeSupported("audio/webm") && (
                <option value="webm">WebM · browser encoded</option>
              )}
          </select>
        </label>
        <div className="button-row">
          {s.recording === "inactive" ? (
            <button
              className="record-start"
              disabled={busy}
              onClick={() =>
                void engine
                  .startRecording(format)
                  .catch((e) => onError(String(e)))
              }
            >
              <Circle size={14} /> Start recording
            </button>
          ) : (
            <>
              <button
                className="secondary"
                onClick={() =>
                  s.recording === "paused"
                    ? engine.resumeRecording()
                    : engine.pauseRecording()
                }
              >
                {s.recording === "paused" ? (
                  <Play size={14} />
                ) : (
                  <Pause size={14} />
                )}{" "}
                {s.recording === "paused" ? "Resume" : "Pause"}
              </button>
              <button
                className="record-start"
                disabled={busy}
                onClick={() => void stop()}
              >
                <Square size={14} /> Stop & save
              </button>
            </>
          )}
        </div>
      </div>
      <p className="muted">
        Captures the post-mixer master, including EQ and effects. Headphone cue
        is excluded. Save regularly; WAV capture uses memory.
      </p>
      {recordings.length > 0 && (
        <div className="recording-history">
          {recordings.map((r) => (
            <div key={r.id}>
              <Music2 size={16} />
              <span>
                <b>{r.name}</b>
                <small>
                  {time(r.duration)} · {(r.blob.size / 1024 / 1024).toFixed(1)}{" "}
                  MB · {r.format.toUpperCase()}
                </small>
              </span>
              <RecordingAudio blob={r.blob} />
              <button
                className="secondary"
                aria-label={`Download ${r.name}`}
                onClick={() => download(r.blob, `${r.name}.${r.format}`)}
              >
                <Download size={14} />
              </button>
              <button
                className="icon-button"
                aria-label={`Delete ${r.name}`}
                onClick={() =>
                  void recordingDb().then(async (db) => {
                    await db.delete("recordings", r.id);
                    setRecordings((all) => all.filter((a) => a.id !== r.id));
                  })
                }
              >
                <Trash2 size={14} />
              </button>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
export function SamplerPanel({
  onError,
  onClose,
}: {
  onError: (s: string) => void;
  onClose: () => void;
}) {
  const { tracks } = useLibrary();
  useEngine();
  const [bank, setBank] = useState(0);
  const [slots, setSlots] = usePreference<SampleSlot[]>(
    "samples",
    Array.from({ length: 32 }, blank),
  );
  const [selected, setSelected] = useState(0);
  const pending = useRef<Record<number, number>>({});
  const sample = slots[selected] || blank();
  const update = (patch: Partial<SampleSlot>) =>
    setSlots((all) =>
      all.map((s, i) => (i === selected ? { ...s, ...patch } : s)),
    );
  const trigger = async (i: number) => {
    const slot = slots[i];
    if (!slot?.trackId) {
      setSelected(i);
      return;
    }
    try {
      const token = (pending.current[i] || 0) + 1;
      pending.current[i] = token;
      const buffer = await library.getBuffer(slot.trackId);
      await engine.init();
      if (pending.current[i] !== token) return;
      engine.triggerSample(i, buffer, {
        gain: slot.volume,
        loop: slot.loop,
        start: slot.start,
        end: slot.end || buffer.duration,
        quantize: slot.quantize ? 1 : 0,
        route: slot.route ?? "master",
      });
    } catch (e) {
      onError(String(e));
    }
  };
  return (
    <section className="tool-panel">
      <header>
        <div>
          <span className="eyebrow">PERFORMANCE SAMPLER</span>
          <h2>One touch. Another layer.</h2>
        </div>
        <div className="button-row">
          <button
            className={`secondary ${bank === 0 ? "selected" : ""}`}
            onClick={() => setBank(0)}
          >
            BANK A
          </button>
          <button
            className={`secondary ${bank === 1 ? "selected" : ""}`}
            onClick={() => setBank(1)}
          >
            BANK B
          </button>
          <button
            className="secondary"
            onClick={() => {
              slots.forEach((_, i) => {
                pending.current[i] = (pending.current[i] || 0) + 1;
                engine.stopSample(i);
              });
            }}
          >
            Stop all
          </button>
          <button
            className="icon-button"
            aria-label="Close sampler"
            onClick={onClose}
          >
            <X size={18} />
          </button>
        </div>
      </header>
      <div className="sampler-layout">
        <div className="sample-pads">
          {Array.from({ length: 16 }, (_, p) => {
            const i = bank * 16 + p,
              slot = slots[i],
              track = tracks.find((t) => t.id === slot?.trackId);
            return (
              <button
                key={i}
                className={`sample-pad ${selected === i ? "selected" : ""} ${engine.isSamplePlaying(i) ? "playing" : ""}`}
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  setSelected(i);
                  void trigger(i);
                }}
                onPointerUp={() => {
                  if (slot?.gate) {
                    pending.current[i] = (pending.current[i] || 0) + 1;
                    engine.stopSample(i);
                  }
                }}
                onPointerCancel={() => {
                  pending.current[i] = (pending.current[i] || 0) + 1;
                  engine.stopSample(i);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setSelected(i);
                    void trigger(i);
                  }
                }}
                onKeyUp={() => {
                  if (slot?.gate) {
                    pending.current[i] = (pending.current[i] || 0) + 1;
                    engine.stopSample(i);
                  }
                }}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  const trackId = e.dataTransfer.getData(
                    "application/deckroom-track",
                  );
                  if (trackId) {
                    setSelected(i);
                    setSlots((all) =>
                      all.map((s, n) => (n === i ? { ...s, trackId } : s)),
                    );
                  }
                }}
              >
                <span>{(p + 1).toString().padStart(2, "0")}</span>
                <b>{track?.title || "EMPTY"}</b>
                <small>{track ? "TRIGGER" : "DRAG A TRACK"}</small>
              </button>
            );
          })}
        </div>
        <aside className="sample-editor">
          <span className="eyebrow">
            PAD {(selected % 16) + 1} / BANK {selected < 16 ? "A" : "B"}
          </span>
          <select
            aria-label="Sampler pad track"
            value={sample.trackId || ""}
            onChange={(e) =>
              update({ trackId: e.target.value || null, start: 0, end: 0 })
            }
          >
            <option value="">Select from library</option>
            {tracks.map((t) => (
              <option value={t.id} key={t.id}>
                {t.title}
              </option>
            ))}
          </select>
          <label>
            Volume{" "}
            <input
              type="range"
              min="0"
              max="1"
              step=".01"
              value={sample.volume}
              onChange={(e) => update({ volume: Number(e.target.value) })}
            />
          </label>
          <label>
            Start (seconds)
            <input
              type="number"
              min="0"
              step="0.01"
              value={sample.start}
              onChange={(e) =>
                update({ start: Math.max(0, Number(e.target.value)) })
              }
            />
          </label>
          <label>
            End (0 = track end)
            <input
              type="number"
              min="0"
              step="0.01"
              value={sample.end}
              onChange={(e) =>
                update({ end: Math.max(0, Number(e.target.value)) })
              }
            />
          </label>
          <label className="setting-row">
            Loop
            <input
              type="checkbox"
              checked={sample.loop}
              onChange={(e) => update({ loop: e.target.checked })}
            />
          </label>
          <label className="setting-row">
            Gate (hold to play)
            <input
              type="checkbox"
              checked={sample.gate}
              onChange={(e) => update({ gate: e.target.checked })}
            />
          </label>
          <label className="setting-row">
            Quantize to beat
            <input
              type="checkbox"
              checked={sample.quantize || false}
              onChange={(e) => update({ quantize: e.target.checked })}
            />
          </label>
          <label>
            Route
            <select
              aria-label="Sampler output route"
              value={sample.route ?? "master"}
              onChange={(e) =>
                update({
                  route:
                    e.target.value === "master"
                      ? "master"
                      : Number(e.target.value),
                })
              }
            >
              <option value="master">Master</option>
              {[0, 1, 2, 3].map((i) => (
                <option key={i} value={i}>
                  Channel {i + 1}
                </option>
              ))}
            </select>
          </label>
          <button
            className="secondary"
            onClick={() => {
              pending.current[selected] = (pending.current[selected] || 0) + 1;
              engine.stopSample(selected);
            }}
          >
            Stop pad
          </button>
        </aside>
      </div>
    </section>
  );
}
export function AutomixPanel({
  onLoad,
  onError,
  onClose,
}: {
  onLoad: (id: DeckId, track: Track) => Promise<void>;
  onError: (s: string) => void;
  onClose: () => void;
}) {
  const { tracks } = useLibrary();
  const [queue, setQueue] = useState<string[]>([]);
  const [duration, setDuration] = useState(12);
  const [active, setActive] = useState(false);
  const [curve, setCurve] = useState<"equal-power" | "linear">("equal-power");
  const generation = useRef(0);
  const [next, setNext] = useState("");
  const busy = useRef(false),
    activeDeck = useRef<DeckId>("A"),
    queueRef = useRef(queue),
    timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  queueRef.current = queue;
  const stop = () => {
    generation.current++;
    setActive(false);
    engine.cancelCrossfade();
    if (timer.current) clearTimeout(timer.current);
    busy.current = false;
  };
  useEffect(() => {
    if (!active) return;
    const tick = setInterval(() => {
      const current = engine.getSnapshot().decks[activeDeck.current];
      if (busy.current) return;
      if (!current.playing) {
        if (!queueRef.current.length) setActive(false);
        return;
      }
      const remaining =
        (current.duration - engine.getPosition(activeDeck.current)) /
        current.rate;
      if (remaining > duration || !queueRef.current.length) return;
      busy.current = true;
      const token = generation.current;
      const id = queueRef.current[0],
        track = library.getSnapshot().tracks.find((t) => t.id === id);
      if (!track) {
        setQueue((q) => q.slice(1));
        busy.current = false;
        return;
      }
      const target: DeckId = activeDeck.current === "A" ? "B" : "A";
      void onLoad(target, track)
        .then(() => {
          if (generation.current !== token) return;
          if (
            engine.getSnapshot().decks[target].originalBpm > 0 &&
            current.originalBpm > 0
          )
            engine.sync(target);
          engine.play(target);
          engine.scheduleCrossfade(
            activeDeck.current === "A" ? -1 : 1,
            target === "A" ? -1 : 1,
            Math.min(duration, remaining),
          );
          setQueue((q) => q.slice(1));
          timer.current = setTimeout(
            () => {
              engine.pause(activeDeck.current);
              activeDeck.current = target;
              busy.current = false;
            },
            Math.max(0, Math.min(duration, remaining)) * 1000,
          );
        })
        .catch((e) => {
          onError(String(e));
          stop();
        });
    }, 250);
    return () => clearInterval(tick);
  }, [active, duration, onLoad, onError]);
  useEffect(
    () => () => {
      generation.current++;
      engine.cancelCrossfade();
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );
  const start = async () => {
    try {
      if (!queue.length) return;
      const s = engine.getSnapshot();
      if (Object.values(s.decks).some((d) => d.playing))
        throw new Error(
          "Pause all decks before starting Automix. It takes control of decks A/B and the shared crossfader.",
        );
      const t = tracks.find((t) => t.id === queue[0]);
      if (!t) return;
      const token = ++generation.current;
      await onLoad("A", t);
      if (token !== generation.current) return;
      engine.setChannel(0, { source: "A", assignment: "A", fader: 0.8 });
      engine.setChannel(1, { source: "B", assignment: "B", fader: 0.8 });
      engine.setMixer({ crossfader: -1, curve });
      activeDeck.current = "A";
      setQueue((q) => q.slice(1));
      engine.play("A");
      setActive(true);
    } catch (e) {
      onError(String(e));
    }
  };
  return (
    <section className="tool-panel">
      <header>
        <div>
          <span className="eyebrow">OPTIONAL AUTOMIX</span>
          <h2>{active ? "Automix is performing" : "Build a practice queue"}</h2>
        </div>
        <button
          className="icon-button"
          aria-label="Close automix"
          onClick={() => {
            stop();
            onClose();
          }}
        >
          <X size={18} />
        </button>
      </header>
      <p className="muted">
        Takes control of decks A/B and schedules equal-power crossfades on the
        audio clock. Stop Automix to return to manual mixing. Avoid changing
        decks or routing while it runs.
      </p>
      <div className="button-row">
        <select
          aria-label="Add track to automix"
          value={next}
          onChange={(e) => setNext(e.target.value)}
        >
          <option value="">Select a track</option>
          {tracks.map((t) => (
            <option key={t.id} value={t.id}>
              {t.title}
            </option>
          ))}
        </select>
        <button
          className="secondary"
          disabled={!next}
          onClick={() => {
            setQueue((q) => [...q, next]);
            setNext("");
          }}
        >
          <Plus size={14} /> Queue
        </button>
        <label className="inline-label">
          Transition{" "}
          <input
            aria-label="Automix transition seconds"
            type="number"
            min="2"
            max="60"
            value={duration}
            onChange={(e) =>
              setDuration(Math.max(2, Math.min(60, Number(e.target.value))))
            }
          />{" "}
          seconds
        </label>
        <select
          aria-label="Automix transition curve"
          disabled={active}
          value={curve}
          onChange={(e) => setCurve(e.target.value as typeof curve)}
        >
          <option value="equal-power">Equal power</option>
          <option value="linear">Linear</option>
        </select>
        <button
          className="primary"
          disabled={!active && !queue.length}
          onClick={() => (active ? stop() : void start())}
        >
          {active ? "Stop Automix" : "Start Automix"}
        </button>
      </div>
      <ol className="automix-queue">
        {queue.map((id, i) => (
          <li key={`${id}-${i}`}>
            <span>
              {tracks.find((t) => t.id === id)?.title || "Missing track"}
            </span>
            <button
              className="icon-button"
              aria-label={`Remove queue item ${i + 1}`}
              onClick={() => setQueue((q) => q.filter((_, n) => n !== i))}
            >
              <X size={13} />
            </button>
          </li>
        ))}
      </ol>
    </section>
  );
}
