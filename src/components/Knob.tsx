import { useRef, useState, type CSSProperties } from "react";
import "./controls.css";

export interface KnobProps {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
  defaultValue?: number;
  format?: (value: number) => string;
  size?: number;
  color?: string;
}
const clamp = (n: number, min: number, max: number) =>
  Math.min(max, Math.max(min, n));
export function Knob({
  label,
  value,
  min,
  max,
  onChange,
  defaultValue = (min + max) / 2,
  format,
  size = 38,
  color = "#d4d4cf",
}: KnobProps) {
  const drag = useRef<{ y: number; value: number } | null>(null);
  const [active, setActive] = useState(false);
  const bipolar = min < 0 && max > 0 && defaultValue === 0;
  const toUnit = (v: number) =>
    bipolar
      ? v <= 0
        ? (0.5 * (v - min)) / -min
        : 0.5 + (0.5 * v) / max
      : (v - min) / (max - min);
  const fromUnit = (v: number) =>
    bipolar
      ? v <= 0.5
        ? min + v * 2 * -min
        : (v - 0.5) * 2 * max
      : min + v * (max - min);
  const normal = clamp(toUnit(value), 0, 1);
  const display = format ? format(value) : value.toFixed(2);
  return (
    <div
      className={`knob-control ${active ? "is-adjusting" : ""}`}
      style={
        {
          "--knob-size": `${size}px`,
          "--control-color": color,
        } as CSSProperties
      }
    >
      <span className="hardware-label knob-label">{label}</span>
      <div
        className="knob-wrap"
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={value}
        aria-valuetext={display}
        title={`${label}: ${display} · drag to adjust · Shift for fine control · double-click to reset`}
        onPointerDown={(e) => {
          e.preventDefault();
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = { y: e.clientY, value: normal };
          setActive(true);
        }}
        onPointerMove={(e) => {
          if (drag.current) {
            const delta =
              (drag.current.y - e.clientY) / (e.shiftKey ? 1500 : 150);
            onChange(fromUnit(clamp(drag.current.value + delta, 0, 1)));
          }
        }}
        onPointerUp={() => {
          drag.current = null;
          setActive(false);
        }}
        onPointerCancel={() => {
          drag.current = null;
          setActive(false);
        }}
        onDoubleClick={() => onChange(defaultValue)}
        onKeyDown={(e) => {
          const step = (max - min) / (e.shiftKey ? 1000 : 100);
          if (
            [
              "ArrowUp",
              "ArrowRight",
              "ArrowDown",
              "ArrowLeft",
              "Home",
              "End",
            ].includes(e.key)
          ) {
            e.preventDefault();
            onChange(
              e.key === "Home"
                ? min
                : e.key === "End"
                  ? max
                  : clamp(
                      value +
                        (["ArrowUp", "ArrowRight"].includes(e.key)
                          ? step
                          : -step),
                      min,
                      max,
                    ),
            );
          }
        }}
      >
        <svg className="knob-scale" viewBox="0 0 60 60" aria-hidden="true">
          <path
            d="M 12.3 47.7 A 25 25 0 1 1 47.7 47.7"
            fill="none"
            stroke="#414443"
            strokeWidth="1.4"
          />
          <path
            d="M 12.3 47.7 A 25 25 0 1 1 47.7 47.7"
            fill="none"
            stroke={color}
            strokeWidth="1.8"
            pathLength={100}
            strokeDasharray={`${normal * 100} 100`}
            opacity=".8"
          />
          <path d="M30 2v4 M3 30h3 M54 30h3" stroke="#90938e" strokeWidth="1" />
        </svg>
        <div
          className="knob-cap"
          style={{ transform: `rotate(${-135 + normal * 270}deg)` }}
        >
          <i />
        </div>
      </div>
      <output className="knob-value">{display}</output>
    </div>
  );
}
export default Knob;
