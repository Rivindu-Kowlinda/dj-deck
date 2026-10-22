import { useEffect, useRef, useState } from "react";
import {
  X,
  Headphones,
  SlidersHorizontal,
  Keyboard,
  Cable,
  HardDrive,
  Mic2,
  Info,
  Download,
  Upload,
} from "lucide-react";
import { engine } from "../audio/engine";
import { library } from "../library/library";
import { useEngine, usePreference } from "../state/hooks";
import { actions, defaultKeys, midi } from "../state/controls";
import { readLocal, writeLocal } from "../utils/format";
export function Settings({
  onClose,
  onError,
  onKeysChange,
}: {
  onClose: () => void;
  onError: (s: string) => void;
  onKeysChange: () => void;
}) {
  const s = useEngine();
  const [tab, setTab] = useState("audio");
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [masterDevice, setMasterDevice] = useState(engine.getRouting().master);
  const [cueDevice, setCueDevice] = useState(engine.getRouting().cue);
  const [split, setSplit] = useState(engine.getRouting().split);
  const [mic, setMic] = useState(engine.getRouting().mic);
  const [micGain, setMicGain] = useState(0.5);
  const [micDevice, setMicDevice] = useState("");
  const [inputs, setInputs] = useState<MediaDeviceInfo[]>([]);
  const [keys, setKeys] = useState(() => readLocal("keys", defaultKeys));
  const [learning, setLearning] = useState<string | null>(null);
  const [midiAction, setMidiAction] = useState("playA");
  const [, refresh] = useState(0);
  const [storage, setStorage] = useState("Checking storage…");
  const [protect, setProtect] = usePreference("protect", true);
  const [practice, setPractice] = usePreference("practice", false);
  const backup = useRef<HTMLInputElement>(null),
    mapping = useRef<HTMLInputElement>(null);
  const safe = async (fn: () => unknown) => {
    try {
      await fn();
    } catch (e) {
      onError(e instanceof Error ? e.message : String(e));
    }
  };
  useEffect(() => {
    midi.onChange = () => refresh((x) => x + 1);
    navigator.storage
      ?.estimate()
      .then((e) =>
        setStorage(
          `${((e.usage ?? 0) / 1024 / 1024).toFixed(1)} MB used · ${((e.quota ?? 0) / 1024 / 1024 / 1024).toFixed(1)} GB available quota`,
        ),
      );
    return () => {
      midi.onChange = null;
    };
  }, []);
  useEffect(() => {
    if (!learning) return;
    const handler = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.code === "Escape") {
        setLearning(null);
        return;
      }
      const conflict = Object.entries(keys).find(
        ([id, key]) => key === e.code && id !== learning,
      );
      if (conflict) {
        onError(
          `That key is assigned to ${actions.find((a) => a.id === conflict[0])?.label}. Clear it first.`,
        );
        return;
      }
      const updated = { ...keys, [learning]: e.code };
      setKeys(updated);
      writeLocal("keys", updated);
      onKeysChange();
      setLearning(null);
    };
    window.addEventListener("keydown", handler, true);
    return () => window.removeEventListener("keydown", handler, true);
  }, [learning, keys, onError, onKeysChange]);
  const selectOutput = async () => {
    const media = navigator.mediaDevices as MediaDevices & {
      selectAudioOutput?: () => Promise<MediaDeviceInfo>;
    };
    if (media?.selectAudioOutput) {
      await media.selectAudioOutput();
    }
    const all = await media.enumerateDevices();
    setDevices(all.filter((d) => d.kind === "audiooutput"));
    setInputs(all.filter((d) => d.kind === "audioinput"));
  };
  return (
    <div
      className="modal-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <section
        className="settings-modal"
        role="dialog"
        aria-modal="true"
        aria-label="Settings"
      >
        <header>
          <div>
            <span className="eyebrow">DECKROOM PREFERENCES</span>
            <h2>Your booth. Your setup.</h2>
          </div>
          <button
            className="icon-button"
            aria-label="Close settings"
            onClick={onClose}
          >
            <X />
          </button>
        </header>
        <div className="settings-layout">
          <nav>
            {[
              ["audio", SlidersHorizontal, "Audio & routing"],
              ["keyboard", Keyboard, "Keyboard"],
              ["midi", Cable, "MIDI controller"],
              ["library", HardDrive, "Library & storage"],
              ["about", Info, "Capabilities"],
            ].map(([id, Icon, label]) => (
              <button
                key={String(id)}
                className={tab === id ? "selected" : ""}
                onClick={() => setTab(String(id))}
              >
                {typeof Icon !== "string" && <Icon size={16} />}
                <span>{String(label)}</span>
              </button>
            ))}
          </nav>
          <div className="settings-content">
            {tab === "audio" && (
              <>
                <h3>Audio engine</h3>
                <div className="stats-grid">
                  <div>
                    <span>STATE</span>
                    <b>{s.contextState}</b>
                  </div>
                  <div>
                    <span>SAMPLE RATE</span>
                    <b>
                      {s.sampleRate
                        ? `${s.sampleRate / 1000} kHz`
                        : "Not activated"}
                    </b>
                  </div>
                  <div>
                    <span>REPORTED LATENCY</span>
                    <b>
                      {s.latency
                        ? `${(s.latency * 1000).toFixed(1)} ms`
                        : "Browser managed"}
                    </b>
                  </div>
                </div>
                <button
                  className="secondary"
                  onClick={() => safe(() => engine.init())}
                >
                  Activate / recover audio
                </button>
                <h3>
                  <Headphones size={15} /> Output routing
                </h3>
                <p>
                  Master and headphone cue use separate buses. Select a
                  different hardware output for cue, or use split mono with a
                  splitter cable.
                </p>
                <button
                  className="secondary"
                  onClick={() => safe(selectOutput)}
                >
                  Find audio outputs
                </button>
                <label className="setting-row">
                  Master output
                  <select
                    value={masterDevice}
                    onChange={(e) =>
                      safe(async () => {
                        await engine.setMasterOutput(e.target.value);
                        setMasterDevice(e.target.value);
                      })
                    }
                  >
                    <option value="default">System default</option>
                    {devices
                      .filter((d) => d.deviceId !== "default")
                      .map((d) => (
                        <option key={d.deviceId} value={d.deviceId}>
                          {d.label || `Output ${d.deviceId.slice(0, 6)}`}
                        </option>
                      ))}
                  </select>
                </label>
                <label className="setting-row">
                  Headphone cue
                  <select
                    value={cueDevice}
                    onChange={(e) =>
                      safe(async () => {
                        await engine.setCueOutput(e.target.value);
                        setCueDevice(e.target.value);
                      })
                    }
                  >
                    <option value="">Not connected</option>
                    {devices
                      .filter(
                        (d) =>
                          d.deviceId !== masterDevice &&
                          d.deviceId !== "default",
                      )
                      .map((d) => (
                        <option key={d.deviceId} value={d.deviceId}>
                          {d.label || `Output ${d.deviceId.slice(0, 6)}`}
                        </option>
                      ))}
                  </select>
                </label>
                <p className="capability-note">
                  Device selection:{" "}
                  {typeof AudioContext !== "undefined" &&
                  "setSinkId" in AudioContext.prototype
                    ? "master supported"
                    : "system output only"}{" "}
                  ·{" "}
                  {"setSinkId" in HTMLMediaElement.prototype
                    ? "cue supported"
                    : "separate cue device unavailable"}
                  . Device permissions and browser policies may restrict access.
                </p>
                <label className="setting-row">
                  Split mono: master left / cue right
                  <input
                    type="checkbox"
                    checked={split}
                    onChange={(e) =>
                      safe(() => {
                        engine.setSplitCue(e.target.checked);
                        setSplit(e.target.checked);
                      })
                    }
                  />
                </label>
                <label className="setting-row">
                  Master limiter
                  <input
                    type="checkbox"
                    checked={s.mixer.limiter}
                    onChange={(e) =>
                      engine.setMixer({ limiter: e.target.checked })
                    }
                  />
                </label>
                <label className="setting-row">
                  Headroom
                  <select
                    aria-label="Mixing headroom"
                    value={engine.getRouting().headroomDb}
                    onChange={(e) => engine.setHeadroom(Number(e.target.value))}
                  >
                    {[-3, -6, -9, -12, -18].map((v) => (
                      <option key={v} value={v}>
                        {v} dB
                      </option>
                    ))}
                  </select>
                </label>
                <label className="setting-row">
                  Mono master
                  <input
                    type="checkbox"
                    checked={engine.getRouting().mono}
                    onChange={(e) => engine.setMono(e.target.checked)}
                  />
                </label>
                <label className="setting-row">
                  EQ model
                  <select
                    aria-label="Mixer EQ model"
                    value={engine.getEqMode()}
                    onChange={(e) =>
                      engine.setEqMode(e.target.value as "eq" | "isolator")
                    }
                  >
                    <option value="eq">Shelf / peaking EQ · −48 dB</option>
                    <option value="isolator">
                      3-band isolator · full kill
                    </option>
                  </select>
                </label>
                <h3>
                  <Mic2 size={15} /> Microphone
                </h3>
                <p>
                  Microphone input is routed to the master and included in the
                  recording. Use headphones to avoid feedback.
                </p>
                <label className="setting-row">
                  Enable microphone
                  <input
                    type="checkbox"
                    checked={mic}
                    onChange={(e) => {
                      const enabled = e.target.checked;
                      void safe(async () => {
                        await engine.setMic(enabled, micDevice || undefined);
                        setMic(enabled);
                        if (enabled)
                          setInputs(
                            (
                              await navigator.mediaDevices.enumerateDevices()
                            ).filter((d) => d.kind === "audioinput"),
                          );
                        engine.setMicGain(micGain);
                      });
                    }}
                  />
                </label>
                <label className="setting-row">
                  Microphone device
                  <select
                    disabled={mic}
                    value={micDevice}
                    onChange={(e) => setMicDevice(e.target.value)}
                  >
                    <option value="">System default</option>
                    {inputs
                      .filter((d) => d.deviceId !== "default")
                      .map((d) => (
                        <option key={d.deviceId} value={d.deviceId}>
                          {d.label || "Audio input"}
                        </option>
                      ))}
                  </select>
                </label>
                <label className="setting-row">
                  Mic level
                  <input
                    aria-label="Microphone level"
                    type="range"
                    min="0"
                    max="1"
                    step="0.01"
                    value={micGain}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      setMicGain(v);
                      engine.setMicGain(v);
                    }}
                  />
                </label>
              </>
            )}
            {tab === "keyboard" && (
              <>
                <h3>Keyboard shortcuts</h3>
                <p>
                  Click a key to change its assignment. Shortcuts are suspended
                  while typing or editing a dialog. Escape stops all decks in
                  the booth.
                </p>
                <div className="key-map">
                  {actions
                    .filter((a) => !a.continuous)
                    .map((a) => (
                      <div key={a.id}>
                        <span>{a.label}</span>
                        <button
                          className={learning === a.id ? "learning" : ""}
                          onClick={() => setLearning(a.id)}
                        >
                          {learning === a.id
                            ? "Press a key…"
                            : keys[a.id]
                                ?.replace("Key", "")
                                .replace("Digit", "") || "Assign"}
                        </button>
                        {keys[a.id] && (
                          <button
                            aria-label={`Clear ${a.label} shortcut`}
                            onClick={() => {
                              const updated = { ...keys };
                              delete updated[a.id];
                              setKeys(updated);
                              writeLocal("keys", updated);
                              onKeysChange();
                            }}
                          >
                            ×
                          </button>
                        )}
                      </div>
                    ))}
                </div>
                <button
                  className="secondary"
                  onClick={() => {
                    setKeys(defaultKeys);
                    writeLocal("keys", defaultKeys);
                    onKeysChange();
                  }}
                >
                  Restore defaults
                </button>
              </>
            )}
            {tab === "midi" && (
              <>
                <h3>Connect your controller</h3>
                <p>
                  Web MIDI Learn maps note and control-change messages. Browser
                  MIDI permission is only requested when you connect.
                </p>
                <button
                  className="primary"
                  onClick={() => safe(() => midi.connect())}
                >
                  Connect MIDI
                </button>
                <div className="device-list">
                  {midi.access ? (
                    [...midi.access.inputs.values()].map((d) => (
                      <div key={d.id}>
                        <span className="status-dot" />
                        {d.name || "MIDI input"}
                      </div>
                    ))
                  ) : (
                    <p>No MIDI access yet.</p>
                  )}
                </div>
                <label className="setting-row">
                  Target control
                  <select
                    value={midiAction}
                    onChange={(e) => setMidiAction(e.target.value)}
                  >
                    {actions.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.label}
                      </option>
                    ))}
                  </select>
                </label>
                <button
                  disabled={!midi.access}
                  className="secondary"
                  onClick={() => {
                    midi.learn = midi.learn ? null : midiAction;
                    refresh((x) => x + 1);
                  }}
                >
                  {midi.learn
                    ? "Listening… move a control (click to cancel)"
                    : "Learn next MIDI message"}
                </button>
                <p>{Object.keys(midi.mapping).length} saved mappings</p>
                <div className="button-row">
                  <button className="secondary" onClick={() => midi.export()}>
                    <Download size={14} /> Export mappings
                  </button>
                  <button
                    className="secondary"
                    onClick={() => mapping.current?.click()}
                  >
                    <Upload size={14} /> Import mappings
                  </button>
                </div>
                <input
                  ref={mapping}
                  hidden
                  type="file"
                  accept="application/json"
                  onChange={(e) => {
                    if (e.target.files?.[0])
                      void safe(() => midi.import(e.target.files![0]));
                  }}
                />
              </>
            )}
            {tab === "library" && (
              <>
                <h3>Local-first music storage</h3>
                <p>
                  Audio files, waveforms and track preparation live in this
                  browser’s IndexedDB. Music is never uploaded. Browser data
                  clearing removes the local library; export a backup for
                  safekeeping.
                </p>
                <div className="storage-info">{storage}</div>
                <button
                  className="secondary"
                  onClick={() =>
                    safe(async () => {
                      const persistent = await navigator.storage?.persist();
                      setStorage(
                        persistent
                          ? "Persistent storage granted. Backups are still recommended."
                          : "Browser did not grant persistent storage. Export a backup.",
                      );
                    })
                  }
                >
                  Request persistent storage
                </button>
                <div className="button-row">
                  <button
                    className="secondary"
                    onClick={() => safe(() => library.exportBackup())}
                  >
                    <Download size={14} /> Export audio & metadata
                  </button>
                  <button
                    className="secondary"
                    onClick={() => backup.current?.click()}
                  >
                    <Upload size={14} /> Restore backup
                  </button>
                </div>
                <input
                  ref={backup}
                  hidden
                  type="file"
                  accept="application/json,.json"
                  onChange={(e) => {
                    if (e.target.files?.[0])
                      void safe(() => library.importBackup(e.target.files![0]));
                  }}
                />
                <h3>Performance preferences</h3>
                <label className="setting-row">
                  Protect playing decks from track replacement
                  <input
                    type="checkbox"
                    checked={protect}
                    onChange={(e) => setProtect(e.target.checked)}
                  />
                </label>
                <label className="setting-row">
                  Show practice hints
                  <input
                    type="checkbox"
                    checked={practice}
                    onChange={(e) => setPractice(e.target.checked)}
                  />
                </label>
              </>
            )}
            {tab === "about" && (
              <>
                <h3>Built around real audio</h3>
                <p>
                  Four independent AudioWorklet decks, sample-based transport,
                  an actual four-channel mixer, local analysis and post-master
                  recording. Every meter reads the signal and every waveform is
                  derived from track audio.
                </p>
                <h3>Know the limits</h3>
                <ul className="capability-list">
                  <li>
                    <b>Master Tempo:</b> granular overlap-add time stretching.
                    Extreme ratios and percussive material may produce
                    artifacts; this is not a licensed commercial DJ algorithm.
                  </li>
                  <li>
                    <b>Analysis:</b> BPM and musical key are estimates. Check
                    the beatgrid before relying on quantize or sync.
                    Variable-tempo tracks need preparation.
                  </li>
                  <li>
                    <b>Stems:</b> source separation is not installed. No
                    EQ-based imitation is presented as vocals, drums or bass
                    separation.
                  </li>
                  <li>
                    <b>Headphones:</b> independent hardware outputs depend on
                    browser and device support. Split mono is available with the
                    correct cable.
                  </li>
                  <li>
                    <b>Recording:</b> WAV stores PCM in memory during capture.
                    Save recordings regularly. Encoded formats depend on
                    MediaRecorder support.
                  </li>
                  <li>
                    <b>Codecs:</b> decoding is provided by your browser. MP3 and
                    PCM WAV are the safest interchange choices.
                  </li>
                </ul>
                <p className="capability-note">
                  DECKROOM 0.1 · Original interface inspired by professional DJ
                  equipment. Not affiliated with AlphaTheta, Pioneer DJ,
                  rekordbox or Serato.
                </p>
              </>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
