import { useEffect, useRef, useState } from "react";
import type { Point, Sequence, View } from "../engine/lyapunov";
import type { ColorScheme } from "./colorSchemes";
import { FractalRenderer } from "./fractalRenderer";

interface Props {
  view: View;
  sequence: Sequence;
  iterations: number;
  scheme: ColorScheme;
  listener: Point;
  onListenerMove: (p: Point) => void;
  onViewChange: (v: View) => void;
}

const TRAIL_LENGTH = 160;
const MARKER_HIT_RADIUS = 16;
const CLICK_TOLERANCE = 4;
const MIN_SPAN = 1e-5; // below this, float32 precision in the shader breaks up

type Drag =
  | { kind: "listener" }
  | { kind: "pan"; startX: number; startY: number; startView: View; moved: boolean };

export function FractalCanvas({ view, sequence, iterations, scheme, listener, onListenerMove, onViewChange }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const glRef = useRef<HTMLCanvasElement>(null);
  const overlayRef = useRef<HTMLCanvasElement>(null);
  const rendererRef = useRef<FractalRenderer | null>(null);
  const trailRef = useRef<Point[]>([]);
  const dragRef = useRef<Drag | null>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [error, setError] = useState<string | null>(null);

  // Latest values for the native wheel handler
  const latest = useRef({ view, onViewChange });
  latest.current = { view, onViewChange };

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
    };
  }, []);

  // Redraw the fractal only when its inputs change
  useEffect(() => {
    const canvas = glRef.current!;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(size.w * dpr);
    canvas.height = Math.round(size.h * dpr);
    if (size.w > 0) rendererRef.current?.render({ view, sequence, iterations, scheme });
  }, [size, view, sequence, iterations, scheme]);

  const toScreen = (p: Point) => ({
    x: ((p.a - view.aMin) / (view.aMax - view.aMin)) * size.w,
    y: (1 - (p.b - view.bMin) / (view.bMax - view.bMin)) * size.h,
  });

  // Listener marker and its fading trail
  useEffect(() => {
    const trail = trailRef.current;
    const last = trail[trail.length - 1];
    if (!last || last.a !== listener.a || last.b !== listener.b) trail.push(listener);
    if (trail.length > TRAIL_LENGTH) trail.shift();

    const canvas = overlayRef.current!;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(size.w * dpr);
    canvas.height = Math.round(size.h * dpr);
    const ctx = canvas.getContext("2d")!;
    ctx.scale(dpr, dpr);
    ctx.lineCap = "round";
    for (let i = 1; i < trail.length; i++) {
      const p0 = toScreen(trail[i - 1]);
      const p1 = toScreen(trail[i]);
      // Skip jumps (click-to-move) so they don't draw a streak across the image
      if (Math.hypot(p1.x - p0.x, p1.y - p0.y) > 40) continue;
      ctx.strokeStyle = `rgba(255,255,255,${(i / trail.length) * 0.7})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo(p1.x, p1.y);
      ctx.stroke();
    }
    const { x, y } = toScreen(listener);
    ctx.lineWidth = 2;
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
  }, [listener, view, size]);

  const pointAt = (e: React.PointerEvent): Point => {
    const rect = wrapRef.current!.getBoundingClientRect();
    return {
      a: view.aMin + ((e.clientX - rect.left) / rect.width) * (view.aMax - view.aMin),
      b: view.bMax - ((e.clientY - rect.top) / rect.height) * (view.bMax - view.bMin),
    };
  };

  const onPointerDown = (e: React.PointerEvent) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const rect = wrapRef.current!.getBoundingClientRect();
    const marker = toScreen(listener);
    const onMarker = Math.hypot(e.clientX - rect.left - marker.x, e.clientY - rect.top - marker.y) < MARKER_HIT_RADIUS;
    dragRef.current = onMarker
      ? { kind: "listener" }
      : { kind: "pan", startX: e.clientX, startY: e.clientY, startView: view, moved: false };
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const drag = dragRef.current;
    if (!drag) return;
    if (drag.kind === "listener") {
      onListenerMove(pointAt(e));
      return;
    }
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    if (!drag.moved && Math.hypot(dx, dy) < CLICK_TOLERANCE) return;
    drag.moved = true;
    const v = drag.startView;
    const da = (-dx / size.w) * (v.aMax - v.aMin);
    const db = (dy / size.h) * (v.bMax - v.bMin);
    onViewChange({ aMin: v.aMin + da, aMax: v.aMax + da, bMin: v.bMin + db, bMax: v.bMax + db });
  };

  const onPointerUp = (e: React.PointerEvent) => {
    const drag = dragRef.current;
    dragRef.current = null;
    // A click without dragging moves the listener there
    if (drag?.kind === "pan" && !drag.moved) onListenerMove(pointAt(e));
  };

  return (
    <div
      ref={wrapRef}
      className="fractal"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={() => (dragRef.current = null)}
    >
      <canvas ref={glRef} />
      <canvas ref={overlayRef} />
      {error && <div className="fractal-error">{error}</div>}
    </div>
  );
}
