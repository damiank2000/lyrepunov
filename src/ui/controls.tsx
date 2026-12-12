import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { initialSectionOpen, saveSectionOpen, sectionId } from "./sections";

/**
 * A panel section that folds away. Its open or closed state is remembered on this device, and starts
 * from a default that suits the device (see sections.ts). It is a native details element, so the
 * keyboard and screen readers handle it, and what is inside stays mounted while it is closed.
 */
export function Section({ title, children }: { title: string; children: ReactNode }) {
  const [open, setOpen] = useState(() => initialSectionOpen(title));
  return (
    <details
      className="section"
      id={sectionId(title)}
      open={open}
      onToggle={(e) => {
        const now = e.currentTarget.open;
        // The browser also reports the initial state; only a real change is the person's choice
        if (now === open) return;
        setOpen(now);
        saveSectionOpen(title, now);
      }}
    >
      <summary>
        <h2>{title}</h2>
      </summary>
      <div className="section-body">{children}</div>
    </details>
  );
}

interface SliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  format?: (v: number) => string;
  ends?: [string, string];
  hint?: string;
  onChange: (v: number) => void;
}

export function Slider({ label, value, min, max, step = 1, format = String, ends, hint, onChange }: SliderProps) {
  return (
    <div className="slider">
      <span className="slider-head">
        <span>{label}</span>
        <output>{format(value)}</output>
      </span>
      <RangeInput label={label} value={value} min={min} max={max} step={step} valueText={format(value)} onChange={onChange} />
      {ends && (
        <span className="slider-ends">
          <span>{ends[0]}</span>
          <span>{ends[1]}</span>
        </span>
      )}
      {hint && <span className="hint">{hint}</span>}
    </div>
  );
}

/** The width of the handle's grab area, in px. It matches the CSS. */
const THUMB_PX = 32;

/** The slider value for a position along the track (0..1), snapped to `step` and kept in range. */
export function rangeValue(fraction: number, min: number, max: number, step: number) {
  const f = Math.min(1, Math.max(0, fraction));
  const snapped = Math.round((f * (max - min)) / step) * step + min;
  const decimals = (String(step).split(".")[1] ?? "").length;
  return Math.min(max, Math.max(min, Number(snapped.toFixed(decimals))));
}

interface RangeProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  valueText?: string;
  onChange: (v: number) => void;
  onDoubleClick?: () => void;
  title?: string;
}

/**
 * A slider that is hard to move by accident on a touch screen. The browser's own slider jumps to
 * wherever a finger lands on its track, so scrolling the page with a thumb over a slider changes
 * it. This one moves on touch only when its handle is grabbed, and a swipe up or down from
 * anywhere else on it scrolls the page. A mouse can also click the track to jump, as usual.
 */
export function RangeInput({ label, value, min, max, step = 1, valueText, onChange, onDoubleClick, title }: RangeProps) {
  const track = useRef<HTMLDivElement>(null);
  // While dragging: how far the pointer was from the handle's centre when it grabbed it
  const grab = useRef<number | null>(null);
  const fraction = max > min ? (value - min) / (max - min) : 0;

  const moveTo = (clientX: number) => {
    const rect = track.current!.getBoundingClientRect();
    const usable = rect.width - THUMB_PX;
    const next = rangeValue((clientX - (grab.current ?? 0) - rect.left - THUMB_PX / 2) / usable, min, max, step);
    if (next !== value) onChange(next);
  };

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const onHandle = (e.target as HTMLElement).closest(".range-thumb") !== null;
    if (onHandle) {
      const rect = track.current!.getBoundingClientRect();
      const centre = rect.left + THUMB_PX / 2 + fraction * (rect.width - THUMB_PX);
      grab.current = e.clientX - centre;
    } else if (e.pointerType === "mouse") {
      grab.current = 0; // a click on the track jumps there
    } else {
      return; // a touch away from the handle is a scroll, not an adjustment
    }
    e.currentTarget.setPointerCapture(e.pointerId);
    track.current!.focus({ preventScroll: true });
    moveTo(e.clientX);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const big = Math.max(step, (max - min) / 10);
    const delta: Record<string, number> = { ArrowLeft: -step, ArrowDown: -step, ArrowRight: step, ArrowUp: step, PageDown: -big, PageUp: big };
    let next: number | undefined;
    if (e.key in delta) next = rangeValue((value + delta[e.key] - min) / (max - min), min, max, step);
    else if (e.key === "Home") next = min;
    else if (e.key === "End") next = max;
    if (next === undefined) return;
    e.preventDefault();
    if (next !== value) onChange(next);
  };

  return (
    <div
      ref={track}
      className="range"
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={value}
      aria-valuetext={valueText}
      title={title}
      style={{ "--f": fraction } as React.CSSProperties}
      onPointerDown={onPointerDown}
      onPointerMove={(e) => grab.current !== null && moveTo(e.clientX)}
      onPointerUp={() => (grab.current = null)}
      onPointerCancel={() => (grab.current = null)}
      onLostPointerCapture={() => (grab.current = null)}
      onKeyDown={onKeyDown}
      onDoubleClick={onDoubleClick}
    >
      <span className="range-fill" />
      <span className="range-thumb" />
    </div>
  );
}

/** A number box that only commits on blur or Enter, so typing "3." doesn't fight the formatter. */
export function NumberField({ label, value, onCommit }: { label: string; value: number; onCommit: (v: number) => void }) {
  const [draft, setDraft] = useState(format(value));
  useEffect(() => setDraft(format(value)), [value]);
  const commit = () => {
    const v = Number(draft);
    if (Number.isFinite(v)) onCommit(v);
    else setDraft(format(value));
  };
  return (
    <label className="number-field">
      <span>{label}</span>
      <input
        inputMode="decimal"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => e.key === "Enter" && commit()}
      />
    </label>
  );
}

function format(v: number) {
  return Number(v.toPrecision(6)).toString();
}

export function Select<T extends string | number>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <label className="select">
      <span>{label}</span>
      <select
        value={String(value)}
        onChange={(e) => onChange(options.find((o) => String(o.value) === e.target.value)!.value)}
      >
        {options.map((o) => (
          <option key={String(o.value)} value={String(o.value)}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}
