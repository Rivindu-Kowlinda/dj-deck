import { useEffect, useRef } from "react";
import { engine } from "../audio/engine";
import "./controls.css";
export interface MeterProps {
  channel?: number | "master";
  stereo?: boolean;
}
export function Meter({ channel = "master", stereo = false }: MeterProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let frame = 0;
    const peak = [-60, -60],
      peakAt = [0, 0];
    const samples = [new Float32Array(2048), new Float32Array(2048)];
    const paint = () => {
      const nodes = stereo
          ? engine.getStereoAnalysers(channel) || [null, null]
          : [engine.getAnalyser(channel)],
        el = canvas.current;
      if (!el) return;
      const ctx = el.getContext("2d");
      if (!ctx) return;
      const levels = nodes.map((node, index) => {
        if (!node) return -100;
        if (samples[index].length !== node.fftSize)
          samples[index] = new Float32Array(node.fftSize);
        node.getFloatTimeDomainData(samples[index]);
        let sum = 0,
          max = 0;
        for (const v of samples[index]) {
          sum += v * v;
          max = Math.max(max, Math.abs(v));
        }
        const db =
          20 *
          Math.log10(Math.max(0.00001, Math.sqrt(sum / samples[index].length)));
        const instant = 20 * Math.log10(Math.max(0.00001, max));
        if (instant >= peak[index] || performance.now() - peakAt[index] > 700) {
          peak[index] = instant;
          peakAt[index] = performance.now();
        }
        return db;
      });
      const w = el.width,
        h = el.height,
        rows = 18,
        gap = 2,
        segment = (h - gap * (rows - 1)) / rows;
      ctx.clearRect(0, 0, w, h);
      levels.forEach((db, index) => {
        for (let i = 0; i < rows; i++) {
          const threshold = -48 + i * 3;
          const lit =
            db >= threshold ||
            (Math.abs(peak[index] - threshold) < 1.5 &&
              performance.now() - peakAt[index] < 700);
          const colors =
            i > 15
              ? ["#f36f58", "#3b221c"]
              : i > 12
                ? ["#d8bd55", "#38321b"]
                : ["#9aba75", "#253021"];
          ctx.fillStyle = colors[lit ? 0 : 1];
          const y = h - (i + 1) * segment - i * gap;
          if (stereo)
            ctx.fillRect((index * (w + 3)) / 2, y, (w - 3) / 2, segment);
          else ctx.fillRect(0, y, w, segment);
        }
      });
      el.setAttribute(
        "aria-label",
        `${channel === "master" ? "Master" : `Channel ${channel + 1}`} level ${levels.map((db) => (db < -60 ? "silent" : `${Math.round(db)} dBFS`)).join(", ")}`,
      );
      frame = requestAnimationFrame(paint);
    };
    paint();
    return () => cancelAnimationFrame(frame);
  }, [channel, stereo]);
  return (
    <canvas
      ref={canvas}
      width={stereo ? 18 : 7}
      height={126}
      className={`signal-meter ${stereo ? "stereo" : ""}`}
      role="img"
      aria-label="Audio level"
      title={stereo ? "Left / right signal levels" : "Signal level"}
    />
  );
}
export default Meter;
