import { useRef } from "react";
import { Headphones, Radio } from "lucide-react";
import { useEngine } from "../state/hooks";
import { engine } from "../audio/engine";
import { DECK_IDS } from "../types";
import type { ColorFx, BeatFx, ChannelState } from "../types";
import { Knob } from "./Knob";
import { Fader } from "./Fader";
import { Meter } from "./Meter";
import { db } from "../utils/format";
import "./mixer.css";
const colors: ColorFx[] = [
  "FILTER",
  "DUB ECHO",
  "SWEEP",
  "NOISE",
  "CRUSH",
  "SPACE",
];
const effects: BeatFx[] = [
  "DELAY",
  "ECHO",
  "PING PONG",
  "REVERB",
  "SPIRAL",
  "FILTER",
  "FLANGER",
  "PHASER",
  "TRANS",
  "ROLL",
  "TRIPLET ROLL",
  "HELIX",
];
export function Mixer({ onSettings }: { onSettings: () => void }) {
  const s = useEngine(),
    m = s.mixer,
    taps = useRef<number[]>([]);
  const tap = () => {
    const now = performance.now();
    taps.current = taps.current.filter((t) => now - t < 2500);
    taps.current.push(now);
    if (taps.current.length > 1)
      engine.setFx({
        bpm: (60000 * (taps.current.length - 1)) / (now - taps.current[0]),
        auto: false,
      });
  };
  return (
    <section className="mixer chassis" aria-label="Four channel mixer">
      <header className="hardware-heading">
        <span className="hardware-brand">
          DECKROOM <b>M4</b>
        </span>
        <span className="micro-label">4 CHANNEL PERFORMANCE MIXER</span>
        <i className="screw" />
      </header>
      <div className="mixer-body">
        <div className="mixer-channels">
          {m.channels.map((c, i) => (
            <div className="channel-strip" key={i} data-channel={i + 1}>
              <div className="channel-number">
                <span>CH</span> {i + 1}
              </div>
              <select
                aria-label={`Channel ${i + 1} source`}
                className="source-select"
                value={c.source}
                onChange={(e) =>
                  engine.setChannel(i, {
                    source: e.target.value as ChannelState["source"],
                  })
                }
              >
                {DECK_IDS.map((id) => (
                  <option key={id} value={id}>
                    DECK {id}
                  </option>
                ))}
              </select>
              <Knob
                label="TRIM"
                value={c.trim}
                min={0}
                max={2}
                defaultValue={1}
                size={26}
                onChange={(trim) => engine.setChannel(i, { trim })}
                format={(v) =>
                  `${v === 0 ? "−∞" : (20 * Math.log10(v)).toFixed(1)} dB`
                }
              />
              <div className="eq-block">
                {(["high", "mid", "low"] as const).map((band) => (
                  <Knob
                    key={band}
                    label={band === "high" ? "HI" : band.toUpperCase()}
                    value={c[band]}
                    min={-48}
                    max={12}
                    defaultValue={0}
                    size={28}
                    onChange={(v) => engine.setChannel(i, { [band]: v })}
                    format={db}
                  />
                ))}
              </div>
              <div className="color-knob">
                <Knob
                  label="COLOR"
                  value={c.color}
                  min={-1}
                  max={1}
                  defaultValue={0}
                  size={30}
                  color="#79adc5"
                  onChange={(color) => engine.setChannel(i, { color })}
                  format={(v) =>
                    v === 0
                      ? "CENTER"
                      : `${v < 0 ? "LOW" : "HIGH"} ${Math.abs(v * 100).toFixed(0)}%`
                  }
                />
                <div className="tiny-scale">
                  <span>LOW</span>
                  <span>HI</span>
                </div>
              </div>
              <button
                className={`hardware-btn cue-channel ${c.cue ? "amber active" : ""}`}
                aria-label={`Channel ${i + 1} headphone cue`}
                aria-pressed={c.cue}
                onClick={() => engine.setChannel(i, { cue: !c.cue })}
              >
                CUE
              </button>
              <div className="channel-fader">
                <div className="fader-ticks">
                  <span>10</span>
                  <span>8</span>
                  <span>6</span>
                  <span>4</span>
                  <span>2</span>
                  <span>0</span>
                </div>
                <Fader
                  label={`Channel ${i + 1} level`}
                  value={c.fader}
                  min={0}
                  max={1}
                  defaultValue={0.8}
                  vertical
                  onChange={(fader) => engine.setChannel(i, { fader })}
                />
                <Meter channel={i} />
              </div>
              <select
                className="assign-select"
                aria-label={`Channel ${i + 1} crossfader assignment`}
                value={c.assignment}
                onChange={(e) =>
                  engine.setChannel(i, {
                    assignment: e.target.value as ChannelState["assignment"],
                  })
                }
              >
                <option>A</option>
                <option>THRU</option>
                <option>B</option>
              </select>
            </div>
          ))}
        </div>
        <aside className="mixer-master">
          <span className="section-label">MASTER</span>
          <Knob
            label="LEVEL"
            value={m.master}
            min={0}
            max={1}
            defaultValue={0.75}
            onChange={(master) => engine.setMixer({ master })}
            size={30}
          />
          <div className="master-meter">
            <Meter channel="master" stereo />
            <div className="master-meter-labels">
              <span>+9</span>
              <span>+6</span>
              <span>0</span>
              <span>−6</span>
              <span>−12</span>
              <span>−24</span>
            </div>
          </div>
          <button
            className={`hardware-btn small ${m.limiter ? "active green" : ""}`}
            onClick={() => engine.setMixer({ limiter: !m.limiter })}
            aria-pressed={m.limiter}
          >
            LIMITER
          </button>
          <div className="beat-fx-section">
            <span className="section-label">BEAT FX</span>
            <div className="fx-display">
              <span>
                {m.fx.auto
                  ? s.decks[s.masterDeck].bpm
                    ? "AUTO"
                    : "INTERNAL"
                  : "MANUAL"}{" "}
                BPM
              </span>
              <strong>
                {!m.fx.auto ? (
                  <input
                    aria-label="Manual effect BPM"
                    type="number"
                    min="30"
                    max="300"
                    step=".1"
                    value={m.fx.bpm}
                    onChange={(e) =>
                      engine.setFx({ bpm: Number(e.target.value) })
                    }
                  />
                ) : (
                  (m.fx.auto
                    ? s.decks[s.masterDeck].bpm || 120
                    : m.fx.bpm
                  ).toFixed(1)
                )}
              </strong>
              <b>{m.fx.beats} BEAT</b>
            </div>
            <select
              aria-label="Beat effect"
              value={m.fx.type}
              onChange={(e) => engine.setFx({ type: e.target.value as BeatFx })}
            >
              {effects.map((fx) => (
                <option key={fx}>{fx}</option>
              ))}
            </select>
            <select
              aria-label="Beat effect target"
              value={m.fx.target}
              onChange={(e) =>
                engine.setFx({
                  target:
                    e.target.value === "master"
                      ? "master"
                      : Number(e.target.value),
                })
              }
            >
              <option value="master">MASTER</option>
              {[0, 1, 2, 3].map((i) => (
                <option key={i} value={i}>
                  CH {i + 1}
                </option>
              ))}
            </select>
            <div className="beat-select">
              <button
                aria-label="Halve effect beat interval"
                onClick={() =>
                  engine.setFx({ beats: Math.max(0.03125, m.fx.beats / 2) })
                }
              >
                ◀
              </button>
              <button
                aria-label="Double effect beat interval"
                onClick={() =>
                  engine.setFx({ beats: Math.min(16, m.fx.beats * 2) })
                }
              >
                ▶
              </button>
            </div>
            <div className="beat-select">
              <button onClick={tap}>TAP</button>
              <button
                className={m.fx.auto ? "active blue" : ""}
                onClick={() => engine.setFx({ auto: !m.fx.auto })}
              >
                AUTO
              </button>
            </div>
            <Knob
              label="LEVEL / DEPTH"
              value={m.fx.wet}
              min={0}
              max={1}
              defaultValue={0.3}
              size={32}
              color="#79adc5"
              onChange={(wet) => engine.setFx({ wet })}
            />
            <button
              className={`fx-on ${m.fx.enabled ? "active" : ""}`}
              aria-label="Beat effect on off"
              aria-pressed={m.fx.enabled}
              onClick={() => engine.setFx({ enabled: !m.fx.enabled })}
            >
              ON / OFF
            </button>
          </div>
        </aside>
      </div>
      <div className="mixer-lower">
        <div className="color-fx-bank">
          <span className="section-label">SOUND COLOR FX</span>
          <div>
            {colors.map((fx) => (
              <button
                key={fx}
                className={`hardware-btn ${m.colorFx === fx ? "blue active" : ""}`}
                onClick={() => engine.setMixer({ colorFx: fx })}
                aria-pressed={m.colorFx === fx}
              >
                {fx}
              </button>
            ))}
          </div>
        </div>
        <div className="headphone-controls">
          <button
            className="icon-button"
            aria-label="Headphone output settings"
            title="Configure headphone routing"
            onClick={onSettings}
          >
            <Headphones size={15} />
          </button>
          <Knob
            label="CUE / MASTER"
            value={m.cueMix}
            min={0}
            max={1}
            defaultValue={0}
            size={28}
            onChange={(cueMix) => engine.setMixer({ cueMix })}
          />
          <Knob
            label="LEVEL"
            value={m.cueVolume}
            min={0}
            max={1}
            defaultValue={0.7}
            size={28}
            onChange={(cueVolume) => engine.setMixer({ cueVolume })}
          />
        </div>
      </div>
      <div className="crossfader-panel">
        <span className="cross-letter">A</span>
        <Fader
          vertical={false}
          label="Crossfader"
          value={m.crossfader}
          min={-1}
          max={1}
          defaultValue={0}
          onChange={(crossfader) => engine.setMixer({ crossfader })}
        />
        <span className="cross-letter">B</span>
      </div>
      <footer className="mixer-footer">
        <span>
          <Radio size={10} /> LOCAL AUDIO ENGINE
        </span>
        <select
          aria-label="Crossfader curve"
          value={m.curve}
          onChange={(e) =>
            engine.setMixer({ curve: e.target.value as typeof m.curve })
          }
        >
          <option value="equal-power">EQUAL POWER</option>
          <option value="linear">LINEAR</option>
          <option value="scratch">SHARP CUT</option>
        </select>
        <button
          aria-label="Reverse crossfader"
          aria-pressed={m.hamster}
          className={m.hamster ? "active amber" : ""}
          onClick={() => engine.setMixer({ hamster: !m.hamster })}
        >
          REV
        </button>
      </footer>
    </section>
  );
}
