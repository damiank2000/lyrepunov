import { useRef, useState } from "react";
import type { GardenSettings } from "../audio/garden";
import { loadLevel, measureLoad, TOO_HEAVY_FROM } from "../audio/loadMeter";
import type { Point, Sequence } from "../engine/lyapunov";

interface Props {
  /** What is playing now: the settings as the garden has them, with mutes and solo applied. */
  settings: GardenSettings;
  /** Where the listener is now (it wanders, so this is read at the moment of measuring). */
  getListener: () => Point;
  sequence: Sequence;
}

/**
 * Measures how hard the garden is to play on this device, on demand. It renders a few seconds of
 * the current garden offline and times it, so a slow phone shows a bigger number than a fast PC.
 */
export function LoadMeter({ settings, getListener, sequence }: Props) {
  const [state, setState] = useState<{ cores: number; count: number; quality: string } | "measuring" | "failed" | null>(null);
  const busy = useRef(false);

  const measure = async () => {
    if (busy.current) return;
    busy.current = true;
    setState("measuring");
    try {
      const playing = settings.instruments.filter((i) => !settings.muted[i.id] && i.mix.volume > -40).length;
      const cores = await measureLoad(settings, getListener(), sequence);
      setState({ cores, count: playing, quality: settings.quality });
    } catch {
      setState("failed");
    } finally {
      busy.current = false;
    }
  };

  const result = typeof state === "object" && state !== null ? state : null;
  const level = result ? loadLevel(result.cores) : null;
  const percent = result ? Math.min(100, Math.round((result.cores / TOO_HEAVY_FROM) * 100)) : 0;
  return (
    <div className={`load-meter${level ? ` load-${level.replace(" ", "-")}` : ""}`}>
      <button className="secondary" onClick={measure} disabled={state === "measuring"}>
        {state === "measuring" ? "Measuring…" : "Measure audio load"}
      </button>
      <span className="load-bar" title="A full bar is a garden this device will probably struggle with">
        <span style={{ width: `${percent}%` }} />
      </span>
      <output>
        {result ? `${Math.round(result.cores * 100)}% of a core · ${level}` : state === "failed" ? "Couldn't measure" : ""}
      </output>
      {result && level !== "comfortable" && (
        <p className="hint load-note">
          {level === "too heavy"
            ? "This is probably too much for this device and is likely to crackle. Remove or mute instruments, or choose Light quality. (The reading runs a little high, so it may still play cleanly.)"
            : "Getting close to this device's limit. Other apps running, or more instruments, may cause crackles."}
        </p>
      )}
    </div>
  );
}
