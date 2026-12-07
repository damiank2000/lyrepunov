import { forwardRef, memo, useEffect, useImperativeHandle, useRef, useState } from "react";
import type { Point, Sequence, View } from "../engine/lyapunov";
import type { ColorScheme } from "./colorSchemes";
import { FractalRenderer } from "./fractalRenderer";

interface Props {
  view: View;
  sequence: Sequence;
  iterations: number;
  scheme: ColorScheme;
  /** Where the listener is after a move the user (or a preset) made. Wandering uses the handle instead. */
  listener: Point;
  onListenerMove: (p: Point) => void;
  onViewChange: (v: View) => void;
}

/** Lets the wandering listener move the marker without re-rendering the app. */
export interface FractalHandle {
  moveListener: (p: Point) => void;
}

const TRAIL_LENGTH = 160;
const TRAIL_BANDS = 8; // the trail fades in this many steps, each drawn as one path
const MARKER_HIT_RADIUS = 16;
const CLICK_TOLERANCE = 4;
const MIN_SPAN = 1e-5; // below this, float32 precision in the shader breaks up
const MAX_DPR = 2;

const pixelRatio = () => Math.min(window.devicePixelRatio || 1, MAX_DPR);

function FractalCanvasInner(
  { view, sequence, iterations, scheme, listener, onListenerMove, onViewChange }: Props,
  handle: React.ForwardedRef<FractalHandle>,
) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const glRef = useRef<HTMLCanvasElement>(null);
  const overlayRef = useRef<HTMLCanvasElement>(null);
  const rendererRef = useRef<FractalRenderer | null>(null);
  const trailRef = useRef<Point[]>([]);
  const listenerRef = useRef<Point>(listener);
  const overlayFrame = useRef(0);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [error, setError] = useState<string | null>(null);

  // Latest values for handlers that outlive a render (wheel, drags, animation frames)
  const latest = useRef({ view, size, onViewChange, onListenerMove });
  latest.current = { view, size, onViewChange, onListenerMove };

  const toScreen = (p: Point) => {
    const { view: v, size: s } = latest.current;
    return { x: ((p.a - v.aMin) / (v.aMax - v.aMin)) * s.w, y: (1 - (p.b - v.bMin) / (v.bMax - v.bMin)) * s.h };
  };

  /** Draws the marker and its fading trail. Called at most once per frame. */
  const drawOverlay = () => {
    overlayFrame.current = 0;
    const canvas = overlayRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const dpr = pixelRatio();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, latest.current.size.w, latest.current.size.h);
    ctx.lineCap = "round";
    ctx.lineWidth = 2;

    // One path per fade band rather than one per segment
    const trail = trailRef.current;
    const bandSize = Math.max(1, Math.ceil(trail.length / TRAIL_BANDS));
    for (let start = 1; start < trail.length; start += bandSize) {
      ctx.beginPath();
      for (let i = start; i < Math.min(start + bandSize, trail.length); i++) {
        const p0 = toScreen(trail[i - 1]);
        const p1 = toScreen(trail[i]);
        // Skip jumps (click-to-move) so they don't draw a streak across the image
        if (Math.hypot(p1.x - p0.x, p1.y - p0.y) > 40) continue;
        ctx.moveTo(p0.x, p0.y);
        ctx.lineTo(p1.x, p1.y);
      }
      ctx.strokeStyle = `rgba(255,255,255,${((start + bandSize / 2) / trail.length) * 0.7})`;
      ctx.stroke();
    }

    const { x, y } = toScreen(listenerRef.current);
    ctx.strokeStyle = "rgba(0,0,0,0.6)";
    ctx.beginPath();
    ctx.arc(x, y, 9, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = "#fff";
    ctx.beginPath();
    ctx.arc(x, y, 7, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = "#fff";
    ctx.beginPath();
    ctx.arc(x, y, 2.5, 0, Math.PI * 2);
    ctx.fill();
  };

  const scheduleOverlay = () => {
    if (!overlayFrame.current) overlayFrame.current = requestAnimationFrame(drawOverlay);
  };

  const moveMarker = (p: Point) => {
    const last = listenerRef.current;
    if (last.a === p.a && last.b === p.b && trailRef.current.length) return;
    listenerRef.current = p;
    const trail = trailRef.current;
    trail.push(p);
    if (trail.length > TRAIL_LENGTH) trail.shift();
    scheduleOverlay();
  };

  useImperativeHandle(handle, () => ({ moveListener: moveMarker }));

  useEffect(() => {
    try {
      rendererRef.current = new FractalRenderer(glRef.current!);
    } catch (e) {
      setError((e as Error).message);
    }
    const wrap = wrapRef.current!;
    const observer = new ResizeObserver(() => setSize({ w: wrap.clientWidth, h: wrap.clientHeight }));
    observer.observe(wrap);

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const { view: v, onViewChange: change } = latest.current;
      const rect = wrap.getBoundingClientRect();
      const fx = (e.clientX - rect.left) / rect.width;
      const fy = 1 - (e.clientY - rect.top) / rect.height;
      const factor = Math.exp(e.deltaY * 0.0015);
      const spanA = Math.max((v.aMax - v.aMin) * factor, MIN_SPAN);
      const spanB = Math.max((v.bMax - v.bMin) * factor, MIN_SPAN);
      // Keep the point under the cursor fixed
      const a = v.aMin + fx * (v.aMax - v.aMin);
      const b = v.bMin + fy * (v.bMax - v.bMin);
      change({ aMin: a - fx * spanA, aMax: a + (1 - fx) * spanA, bMin: b - fy * spanB, bMax: b + (1 - fy) * spanB });
    };
    wrap.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      observer.disconnect();
      wrap.removeEventListener("wheel", onWheel);
      cancelAnimationFrame(overlayFrame.current);
    };
  }, []);

  // Redraw the fractal only when its inputs change, and at most once per frame: a burst of
  // changes (dragging Detail, panning, zooming) costs one expensive shader pass, not one each.
  useEffect(() => {
    if (size.w === 0) return;
    const frame = requestAnimationFrame(() => {
      const canvas = glRef.current!;
      const dpr = pixelRatio();
      canvas.width = Math.round(size.w * dpr);
      canvas.height = Math.round(size.h * dpr);
      rendererRef.current?.render({ view, sequence, iterations, scheme });
    });
    return () => cancelAnimationFrame(frame);
  }, [size, view, sequence, iterations, scheme]);

  // The overlay's bitmap is only reallocated when the canvas changes size, never per move
  useEffect(() => {
    const canvas = overlayRef.current!;
    const dpr = pixelRatio();
    canvas.width = Math.round(size.w * dpr);
    canvas.height = Math.round(size.h * dpr);
    scheduleOverlay();
  }, [size]);

  useEffect(() => scheduleOverlay(), [view]);

  // Moves the user (or a preset or saved garden) made
  useEffect(() => moveMarker(listener), [listener]);

  const onPointerDown = (e: React.PointerEvent) => {
    const el = e.currentTarget as HTMLDivElement;
    el.setPointerCapture(e.pointerId);
    const rect = el.getBoundingClientRect();
    const marker = toScreen(listenerRef.current);
    const onMarker = Math.hypot(e.clientX - rect.left - marker.x, e.clientY - rect.top - marker.y) < MARKER_HIT_RADIUS;
    const startView = latest.current.view;
    const startX = e.clientX;
    const startY = e.clientY;
    let x = startX;
    let y = startY;
    let moved = false;
    let frame = 0;

    const pointAt = (cx: number, cy: number): Point => {
      const v = latest.current.view;
      return {
        a: v.aMin + ((cx - rect.left) / rect.width) * (v.aMax - v.aMin),
        b: v.bMax - ((cy - rect.top) / rect.height) * (v.bMax - v.bMin),
      };
    };

    // Applies the latest pointer position; pointer moves are batched to one per frame
    const apply = () => {
      frame = 0;
      if (onMarker) {
        latest.current.onListenerMove(pointAt(x, y));
        return;
      }
      const dx = x - startX;
      const dy = y - startY;
      if (!moved && Math.hypot(dx, dy) < CLICK_TOLERANCE) return;
      moved = true;
      const { size: s, onViewChange: change } = latest.current;
      const da = (-dx / s.w) * (startView.aMax - startView.aMin);
      const db = (dy / s.h) * (startView.bMax - startView.bMin);
      change({ aMin: startView.aMin + da, aMax: startView.aMax + da, bMin: startView.bMin + db, bMax: startView.bMax + db });
    };

    const onMove = (m: PointerEvent) => {
      x = m.clientX;
      y = m.clientY;
      if (!frame) frame = requestAnimationFrame(apply);
    };
    const finish = (u: PointerEvent, click: boolean) => {
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerup", onUp);
      el.removeEventListener("pointercancel", onCancel);
      cancelAnimationFrame(frame);
      if (!click) return;
      x = u.clientX;
      y = u.clientY;
      apply();
      // A click without dragging moves the listener there
      if (!onMarker && !moved) latest.current.onListenerMove(pointAt(x, y));
    };
    const onUp = (u: PointerEvent) => finish(u, true);
    const onCancel = (u: PointerEvent) => finish(u, false);

    // Listeners exist only while a button is held, so hovering costs nothing
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerup", onUp);
    el.addEventListener("pointercancel", onCancel);
  };

  return (
    <div ref={wrapRef} className="fractal" onPointerDown={onPointerDown}>
      <canvas ref={glRef} />
      <canvas ref={overlayRef} />
      {error && <div className="fractal-error">{error}</div>}
    </div>
  );
}

export const FractalCanvas = memo(forwardRef(FractalCanvasInner));
