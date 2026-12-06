import { useEffect, useRef } from "react";
import { LAYERS, type ChaoticGarden, type Layer } from "../audio/garden";

const LABELS: Record<Layer, string> = { bass: "Bass", melody: "Melody", percussion: "Percussion", texture: "Texture" };
const GLOW_MS = 180;

interface Props {
  garden: ChaoticGarden;
  muted: Record<Layer, boolean>;
  onToggle: (layer: Layer) => void;
}

/** Layer buttons that flash when the layer plays a note. Click one to mute it. */
export function ActivityLights({ garden, muted, onToggle }: Props) {
  const refs = useRef<Partial<Record<Layer, HTMLButtonElement | null>>>({});

  useEffect(() => {
    let frame = 0;
    const draw = () => {
      const now = performance.now();
      for (const layer of LAYERS) {
        const glow = Math.max(0, 1 - (now - garden.activity[layer]) / GLOW_MS);
        refs.current[layer]?.style.setProperty("--glow", glow.toFixed(2));
      }
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [garden]);

  return (
    <div className="layers">
      {LAYERS.map((layer) => (
        <button
          key={layer}
          ref={(el) => (refs.current[layer] = el)}
          className={`layer layer-${layer}${muted[layer] ? " muted" : ""}`}
          aria-pressed={!muted[layer]}
          title={muted[layer] ? `Unmute ${LABELS[layer]}` : `Mute ${LABELS[layer]}`}
          onClick={() => onToggle(layer)}
        >
          <span className="led" />
          {LABELS[layer]}
        </button>
      ))}
    </div>
  );
}
