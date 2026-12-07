import { useEffect, useRef } from "react";
import { LAYERS, type ChaoticGarden, type Layer } from "../audio/garden";
import { VOLUME_OFF, VOLUME_RANGE, type Mix } from "../audio/mix";

const LABELS: Record<Layer, string> = { bass: "Bass", melody: "Melody", percussion: "Percussion", texture: "Texture" };
const GLOW_MS = 180;

const formatVolume = (v: number) => (v <= VOLUME_OFF ? "Off" : `${v > 0 ? "+" : ""}${v} dB`);

interface Props {
  garden: ChaoticGarden;
  muted: Record<Layer, boolean>;
  mix: Mix;
  onToggle: (layer: Layer) => void;
  onVolume: (layer: Layer, volume: number) => void;
}

/**
 * One row per layer: a button that flashes when the layer plays and mutes it
 * when clicked, and the layer's volume fader (all the way down is silent).
 */
export function LayerControls({ garden, muted, mix, onToggle, onVolume }: Props) {
  const refs = useRef<Partial<Record<Layer, HTMLButtonElement | null>>>({});

  useEffect(() => {
    let frame = 0;
    // Only touch the DOM when a light's brightness actually changes: most frames, none do
    const shown: Partial<Record<Layer, string>> = {};
    const draw = () => {
      const now = performance.now();
      for (const layer of LAYERS) {
        const glow = Math.max(0, 1 - (now - garden.activity[layer]) / GLOW_MS).toFixed(2);
        if (glow !== shown[layer]) {
          shown[layer] = glow;
          refs.current[layer]?.style.setProperty("--glow", glow);
        }
      }
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [garden]);

  return (
    <div className="layers">
      {LAYERS.map((layer) => {
        const volume = mix[layer].volume;
        const silent = muted[layer] || volume <= VOLUME_OFF;
        return (
          <div key={layer} className={`layer-row layer-${layer}${silent ? " silent" : ""}`}>
            <button
              ref={(el) => (refs.current[layer] = el)}
              className={`layer${muted[layer] ? " muted" : ""}`}
              aria-pressed={!muted[layer]}
              title={muted[layer] ? `Unmute ${LABELS[layer]}` : `Mute ${LABELS[layer]}`}
              onClick={() => onToggle(layer)}
            >
              <span className="led" />
              {LABELS[layer]}
            </button>
            <input
              type="range"
              min={VOLUME_RANGE[0]}
              max={VOLUME_RANGE[1]}
              step={1}
              value={volume}
              aria-label={`${LABELS[layer]} volume`}
              onChange={(e) => onVolume(layer, Number(e.target.value))}
              onDoubleClick={() => onVolume(layer, 0)}
              title="Double-click to reset to 0 dB"
            />
            <output>{formatVolume(volume)}</output>
          </div>
        );
      })}
    </div>
  );
}
