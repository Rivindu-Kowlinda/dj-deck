import { useRef, type CSSProperties } from "react";
import "./controls.css";
export interface FaderProps {
  label: string;
  value: number;
  min?: number;
  max?: number;
  onChange: (value: number) => void;
  vertical?: boolean;
  defaultValue?: number;
}
export function Fader({
  label,
  value,
  min = 0,
  max = 1,
  onChange,
  vertical = true,
  defaultValue = max,
}: FaderProps) {
  const drag = useRef<{ x: number; y: number; value: number } | null>(null);
  const range = max - min;
  const proportion = Math.max(0, Math.min(1, (value - min) / range));
  const clamp = (v: number) => Math.max(min, Math.min(max, v));
  return (
    <div
      className={`hardware-fader ${vertical ? "vertical" : "horizontal"}`}
      style={
        {
          "--fader-position": `${(vertical ? 1 - proportion : proportion) * 100}%`,
        } as CSSProperties
      }
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-orientation={vertical ? "vertical" : "horizontal"}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={value}
      title={`${label}: ${value.toFixed(2)} · Shift for fine control`}
      onPointerDown={(e) => {
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        const rect = e.currentTarget.getBoundingClientRect();
        const initial = clamp(
          min +
            (vertical
              ? (rect.bottom - e.clientY - 10) / (rect.height - 20)
              : (e.clientX - rect.left - 10) / (rect.width - 20)) *
              range,
        );
        drag.current = {
          x: e.clientX,
          y: e.clientY,
          value: e.shiftKey ? value : initial,
        };
        if (!e.shiftKey) onChange(initial);
      }}
      onPointerMove={(e) => {
        if (!drag.current) return;
        const rect = e.currentTarget.getBoundingClientRect();
        const distance = vertical
          ? drag.current.y - e.clientY
          : e.clientX - drag.current.x;
        const travel = (vertical ? rect.height : rect.width) - 20;
        onChange(
          clamp(
            drag.current.value +
              (distance / travel) * range * (e.shiftKey ? 0.1 : 1),
          ),
        );
      }}
      onPointerUp={() => {
        drag.current = null;
      }}
      onPointerCancel={() => {
        drag.current = null;
      }}
      onDoubleClick={() => onChange(defaultValue)}
      onKeyDown={(e) => {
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
          const sign = ["ArrowUp", "ArrowRight"].includes(e.key) ? 1 : -1;
          onChange(
            e.key === "Home"
              ? min
              : e.key === "End"
                ? max
                : clamp(value + (sign * range) / (e.shiftKey ? 1000 : 100)),
          );
        }
      }}
    >
      <div className="fader-marks" aria-hidden="true">
        {Array.from({ length: 11 }, (_, i) => (
          <i key={i} className={i === 5 ? "center-mark" : ""} />
        ))}
      </div>
      <div className="fader-slot">
        <div className="fader-cap">
          <i />
          <i />
          <i />
        </div>
      </div>
    </div>
  );
}
export default Fader;
