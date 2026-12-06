import type { Point } from "../engine/lyapunov";
import { FractalRenderer, type RenderParams } from "./fractalRenderer";

const SIZE = 96;

// One hidden renderer, reused, so saving doesn't use up the browser's WebGL contexts
let renderer: FractalRenderer | null = null;
let glCanvas: HTMLCanvasElement | null = null;

/** A small JPEG of the fractal with the listener marked, or undefined if WebGL is unavailable. */
export function renderThumbnail(params: RenderParams, listener: Point): string | undefined {
  try {
    if (!renderer) {
      glCanvas = document.createElement("canvas");
      glCanvas.width = glCanvas.height = SIZE;
      renderer = new FractalRenderer(glCanvas);
    }
    renderer.render(params);

    // Copy straight after drawing, before the WebGL buffer is cleared
    const out = document.createElement("canvas");
    out.width = out.height = SIZE;
    const ctx = out.getContext("2d")!;
    ctx.drawImage(glCanvas!, 0, 0);
    const { view } = params;
    const x = ((listener.a - view.aMin) / (view.aMax - view.aMin)) * SIZE;
    const y = (1 - (listener.b - view.bMin) / (view.bMax - view.bMin)) * SIZE;
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = "#fff";
    ctx.beginPath();
    ctx.arc(x, y, 4, 0, Math.PI * 2);
    ctx.stroke();
    return out.toDataURL("image/jpeg", 0.8);
  } catch {
    return undefined;
  }
}
