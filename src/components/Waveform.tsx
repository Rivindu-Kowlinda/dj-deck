import { useEffect, useRef, useState, type CSSProperties } from "react";
import { engine } from "../audio/engine";
import type { DeckId, Track } from "../types";

const COLORS: Record<DeckId, string> = {
  A: "#edb35d",
  B: "#79adc5",
  C: "#b79bd7",
  D: "#a6bc7d",
};
export interface WaveformProps {
  id: DeckId;
  track?: Track;
  overview?: boolean;
  height?: number;
  zoom?: number;
  showZoom?: boolean;
}
export function Waveform({
  id,
  track,
  overview = false,
  height = overview ? 29 : 86,
  zoom: zoomProp,
  showZoom = true,
}: WaveformProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const view = useRef({ start: 0, span: 1, width: 1 });
  const scrubView = useRef<{
    start: number;
    span: number;
    width: number;
  } | null>(null);
  const [zoom, setZoom] = useState(16);
  const [dragging, setDragging] = useState(false);
  useEffect(() => {
    const element = canvas.current;
    if (!element) return;
    const ctx = element.getContext("2d");
    if (!ctx) return;
    let frame = 0,
      width = 0,
      ratio = 1;
    const resize = () => {
      width = element.clientWidth;
      ratio = Math.min(window.devicePixelRatio || 1, 2);
      element.width = width * ratio;
      element.height = height * ratio;
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    };
    const observer = new ResizeObserver(resize);
    observer.observe(element);
    resize();
    const draw = () => {
      const state = engine.getSnapshot().decks[id];
      const position = engine.getPosition(id),
        duration = track?.duration || state.duration || 1;
      const bpm = state.originalBpm || track?.bpm || 120;
      const span = overview ? duration : ((zoomProp ?? zoom) * 60) / bpm;
      const start = overview ? 0 : position - span * 0.28;
      const center = overview ? height * 0.5 : height * 0.56;
      const amplitude = overview ? height * 0.41 : height * 0.33;
      view.current = { start, span, width };
      element.setAttribute("aria-valuenow", position.toFixed(2));
      element.setAttribute("aria-valuetext", `${position.toFixed(1)} seconds`);
      ctx.clearRect(0, 0, width, height);
      ctx.fillStyle = "#090e10";
      ctx.fillRect(0, 0, width, height);
      if (overview) {
        ctx.fillStyle = "#142226";
        ctx.fillRect(0, 0, (position / duration) * width, height);
      }
      ctx.strokeStyle = "#263035";
      ctx.lineWidth = 0.5;
      ctx.beginPath();
      ctx.moveTo(0, center);
      ctx.lineTo(width, center);
      ctx.stroke();
      if (track && track.peaks.length) {
        const peaks = track.peaks,
          lows = track.lowPeaks,
          mids = track.midPeaks,
          highs = track.highPeaks;
        const stride = overview ? 2 : 2;
        for (let x = 0; x < width; x += stride) {
          const second = start + (x / width) * span;
          if (second < 0 || second > duration) continue;
          const first = Math.floor((second / duration) * peaks.length),
            last = Math.min(
              peaks.length - 1,
              Math.ceil(
                ((second + (span / width) * stride) / duration) * peaks.length,
              ),
            );
          let peak = 0,
            low = 0,
            mid = 0,
            high = 0;
          for (let i = first; i <= last; i++) {
            peak = Math.max(peak, peaks[i] || 0);
            low = Math.max(low, lows[i] || 0);
            mid = Math.max(mid, mids[i] || 0);
            high = Math.max(high, highs[i] || 0);
          }
          const visual = Math.pow(Math.min(1, peak), 0.65) * amplitude;
          const total = low + mid + high || 1;
          if (overview) {
            ctx.fillStyle = COLORS[id];
            ctx.globalAlpha = 0.66 + peak * 0.34;
            ctx.fillRect(x, center - visual, stride - 0.5, visual * 2 || 1);
            ctx.globalAlpha = 1;
          } else {
            ctx.fillStyle = "#8aacc7";
            ctx.fillRect(x, center - visual, stride - 0.5, visual * 2);
            const midHeight = (visual * (low + mid)) / total;
            ctx.fillStyle = "#a293ad";
            ctx.fillRect(x, center - midHeight, stride - 0.5, midHeight * 2);
            const lowHeight = (visual * low) / total;
            ctx.fillStyle = "#dd9d6e";
            ctx.fillRect(x, center - lowHeight, stride - 0.5, lowHeight * 2);
          }
        }
        const beatDuration = 60 / bpm;
        const offset = state.gridOffset;
        if (!overview && track.bpm) {
          const firstBeat = Math.max(
            0,
            Math.ceil((start - offset) / beatDuration),
          );
          const endBeat = Math.floor((start + span - offset) / beatDuration);
          for (let beat = firstBeat; beat <= endBeat; beat++) {
            const x = ((offset + beat * beatDuration - start) / span) * width;
            const isBar = beat % 4 === 0;
            ctx.strokeStyle = isBar ? "#9fa9a866" : "#74808433";
            ctx.lineWidth = isBar ? 1 : 0.5;
            ctx.beginPath();
            ctx.moveTo(x, 14);
            ctx.lineTo(x, height);
            ctx.stroke();
            if (isBar) {
              ctx.fillStyle = "#9ba7a7";
              ctx.font = "8px monospace";
              ctx.fillText(`${Math.floor(beat / 4) + 1}`, x + 3, 10);
            }
          }
        }
        if (state.loop) {
          const a = ((state.loop.start - start) / span) * width,
            b = ((state.loop.end - start) / span) * width;
          ctx.fillStyle = state.loop.active ? "#c8ad4022" : "#88918c11";
          ctx.fillRect(a, 0, b - a, height);
          ctx.strokeStyle = state.loop.active ? "#dbc15d" : "#78847f";
          ctx.strokeRect(a, 1, b - a, height - 2);
        }
        const cues = state.hotCues;
        cues.forEach((cue, i) => {
          if (!cue) return;
          const x = ((cue.position - start) / span) * width;
          if (x < 0 || x > width) return;
          ctx.fillStyle = cue.color;
          ctx.fillRect(x, overview ? 0 : 14, 1, height);
          if (!overview) {
            ctx.fillRect(x, 1, 14, 12);
            ctx.fillStyle = "#071010";
            ctx.font = "bold 8px monospace";
            ctx.fillText(String.fromCharCode(65 + i), x + 4, 10);
          }
        });
        const cueX = ((state.cue - start) / span) * width;
        ctx.fillStyle = "#e9b965";
        ctx.beginPath();
        ctx.moveTo(cueX, height);
        ctx.lineTo(cueX - 3, height - 5);
        ctx.lineTo(cueX + 3, height - 5);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.fillStyle = "#556269";
        ctx.font = "9px monospace";
        ctx.textAlign = "center";
        ctx.fillText(
          overview ? "TRACK OVERVIEW" : "LOAD A TRACK TO BEGIN",
          width / 2,
          center + 3,
        );
        ctx.textAlign = "left";
      }
      if (track) {
        const head = ((position - start) / span) * width;
        ctx.fillStyle = "#e8ede7";
        ctx.fillRect(head, 0, 1, height);
        ctx.fillStyle = COLORS[id];
        ctx.beginPath();
        ctx.moveTo(head - 4, 0);
        ctx.lineTo(head + 4, 0);
        ctx.lineTo(head, 5);
        ctx.closePath();
        ctx.fill();
      }
      frame = requestAnimationFrame(draw);
    };
    draw();
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [id, track, overview, height, zoom, zoomProp]);
  const seek = (clientX: number) => {
    if (!track || !canvas.current) return;
    const x = clientX - canvas.current.getBoundingClientRect().left;
    const bounds = scrubView.current || view.current;
    engine.seek(
      id,
      Math.max(
        0,
        Math.min(
          track.duration,
          bounds.start + (x / bounds.width) * bounds.span,
        ),
      ),
    );
  };
  return (
    <div
      className={`waveform ${overview ? "waveform-overview" : "waveform-detail"} ${dragging ? "is-scrubbing" : ""}`}
      style={{ height, "--deck-color": COLORS[id] } as CSSProperties}
    >
      <canvas
        ref={canvas}
        style={{ height }}
        role="slider"
        tabIndex={track ? 0 : -1}
        aria-label={`Deck ${id} ${overview ? "track overview" : "waveform"} seek`}
        aria-valuemin={0}
        aria-valuemax={track?.duration || 0}
        onPointerDown={(e) => {
          if (!track) return;
          e.preventDefault();
          e.currentTarget.setPointerCapture(e.pointerId);
          scrubView.current = { ...view.current };
          setDragging(true);
          seek(e.clientX);
        }}
        onPointerMove={(e) => {
          if (e.buttons === 1 && e.currentTarget.hasPointerCapture(e.pointerId))
            seek(e.clientX);
        }}
        onPointerUp={() => {
          scrubView.current = null;
          setDragging(false);
        }}
        onPointerCancel={() => {
          scrubView.current = null;
          setDragging(false);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
            e.preventDefault();
            engine.seek(
              id,
              engine.getPosition(id) +
                (e.key === "ArrowLeft" ? -1 : 1) * (e.shiftKey ? 0.01 : 1),
            );
          }
        }}
      />
      {!overview && showZoom && (
        <div className="waveform-zoom">
          <button
            type="button"
            aria-label={`Deck ${id} zoom waveform out`}
            onClick={() => setZoom((z) => Math.min(64, z * 2))}
          >
            −
          </button>
          <button
            type="button"
            aria-label={`Deck ${id} zoom waveform in`}
            onClick={() => setZoom((z) => Math.max(4, z / 2))}
          >
            +
          </button>
        </div>
      )}
    </div>
  );
}
export default Waveform;
