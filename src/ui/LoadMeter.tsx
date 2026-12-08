import { useEffect, useRef, useState } from "react";
import type { ChaoticGarden, GardenSettings, PlaybackHealth } from "../audio/garden";
import { loadLevel, measureLoad, TOO_HEAVY_FROM } from "../audio/loadMeter";
import type { Point, Sequence } from "../engine/lyapunov";

interface Props {
  /** What is playing now: the settings as the garden has them, with mutes and solo applied. */
  settings: GardenSettings;
  /** Where the listener is now (it wanders, so this is read at the moment of measuring). */
  getListener: () => Point;
  sequence: Sequence;
  /** For the playback health readout. */
  garden: ChaoticGarden;
}

/**
 * Measures how hard the garden is to play on this device, on demand. It renders a few seconds of
 * the current garden offline and times it, so a slow phone shows a bigger number than a fast PC.
 */
export function LoadMeter({ settings, getListener, sequence, garden }: Props) {
  const [health, setHealth] = useState<{ h: PlaybackHealth; latency: string } | null>(null);
  useEffect(() => {
    const id = setInterval(() => {
      if (!garden.isPlaying) return setHealth(null);
      const ctx = garden.audioContext as AudioContext | null;
      const ms = (s: number | undefined) => (s === undefined ? "?" : `${Math.round(s * 1000)} ms`);
      setHealth({ h: { ...garden.health }, latency: ctx ? `${ctx.sampleRate} Hz, output delay ${ms(ctx.outputLatency)}, buffer ${ms(ctx.baseLatency)}` : "" });
    }, 1000);
    return () => clearInterval(id);
  }, [garden]);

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
      {health && (
        <details className="load-health">
          <summary>
            Playback health: {health.h.late === 0 ? "no late steps" : `${health.h.late} late steps`}
          </summary>
          <p className="hint">
            {health.h.steps} steps played; {health.h.late} reached the audio engine late (worst {health.h.worstLateMs} ms). The smallest
            lead over the audio clock was {health.h.minLeadMs} ms. The page's longest freeze was {health.h.longestStallMs} ms.
            {" "}{health.latency}.
          </p>
          <button className="secondary" onClick={() => garden.resetHealth()}>
            Reset counters
          </button>
        </details>
      )}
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
