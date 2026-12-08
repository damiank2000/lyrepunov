import { useEffect, useRef } from "react";
import type { ChaoticGarden } from "../audio/garden";
import { RangeInput } from "./controls";
import { LAYERS, LAYER_LABELS, MAX_INSTRUMENTS, VOLUME_OFF, VOLUME_RANGE, type InstrumentConfig, type Layer } from "../audio/mix";

const GLOW_MS = 180;

const formatVolume = (v: number) => (v <= VOLUME_OFF ? "Off" : `${v > 0 ? "+" : ""}${v} dB`);

interface Props {
  garden: ChaoticGarden;
  muted: Record<string, boolean>;
  instruments: InstrumentConfig[];
  solo: Record<string, boolean>;
  onSolo: (id: string) => void;
  onToggle: (id: string) => void;
  /** Shows the instrument's detail strip in the mixer. */
  onOpen: (id: string) => void;
  /** Asks to confirm, then removes. */
  onRemove: (id: string) => void;
  onVolume: (id: string, volume: number) => void;
  onAdd: (type: Layer) => void;
}

/**
 * Two lines per instrument. First: its name, a button that flashes when it plays and takes you to
 * its detail strip when clicked, then Mute, Solo and Remove. Second: its volume fader (all the
 * way down is silent).
 */
export function LayerControls({ garden, muted, instruments, solo, onSolo, onToggle, onOpen, onRemove, onVolume, onAdd }: Props) {
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});
  // The animation loop outlives renders, so it reads the current list from here
  const ids = useRef<string[]>([]);
  ids.current = instruments.map((i) => i.id);
  const anySolo = instruments.some((i) => solo[i.id]);

  useEffect(() => {
    let frame = 0;
    // Only touch the DOM when a light's brightness actually changes: most frames, none do
    const shown: Record<string, string> = {};
    const draw = () => {
      const now = performance.now();
      for (const id of ids.current) {
        const glow = Math.max(0, 1 - (now - (garden.activity[id] ?? 0)) / GLOW_MS).toFixed(2);
        if (glow !== shown[id]) {
          shown[id] = glow;
          refs.current[id]?.style.setProperty("--glow", glow);
        }
      }
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [garden]);

  return (
    <div className="layers">
      {instruments.map(({ id, type, name, mix }) => {
        const volume = mix.volume;
        const silent = muted[id] || volume <= VOLUME_OFF || (anySolo && !solo[id]);
        return (
          <div key={id} className={`layer-row layer-${type}${silent ? " silent" : ""}`}>
            <button
              ref={(el) => (refs.current[id] = el)}
              className={`layer${muted[id] ? " muted" : ""}`}
              title={`Show ${name}'s settings`}
              onClick={() => onOpen(id)}
            >
              <span className="led" />
              <span className="layer-name">{name}</span>
            </button>
            <button
              className={`mute${muted[id] ? " on" : ""}`}
              aria-pressed={!!muted[id]}
              title={muted[id] ? `Unmute ${name}` : `Mute ${name}`}
              onClick={() => onToggle(id)}
            >
              M
            </button>
            <button
              className={`solo${solo[id] ? " on" : ""}`}
              aria-pressed={!!solo[id]}
              title={solo[id] ? `Stop soloing ${name}` : `Solo ${name}: hear only this`}
              onClick={() => onSolo(id)}
            >
              S
            </button>
            <button className="remove" title={`Remove ${name}`} aria-label={`Remove ${name}`} onClick={() => onRemove(id)}>
              ✕
            </button>
            <RangeInput
              min={VOLUME_RANGE[0]}
              max={VOLUME_RANGE[1]}
              step={1}
              value={volume}
              label={`${name} volume`}
              valueText={formatVolume(volume)}
              onChange={(v) => onVolume(id, v)}
              onDoubleClick={() => onVolume(id, 0)}
              title="Double-click to reset to 0 dB"
            />
            <output>{formatVolume(volume)}</output>
          </div>
        );
      })}
      <div className="layer-add">
        <span className="layer-count" title="Every instrument costs audio CPU, so the number is limited">
          {instruments.length} / {MAX_INSTRUMENTS}
        </span>
        {LAYERS.map((type) => (
          <button key={type} className={`secondary layer-${type}`} disabled={instruments.length >= MAX_INSTRUMENTS} onClick={() => onAdd(type)}>
            + {LAYER_LABELS[type]}
          </button>
        ))}
      </div>
    </div>
  );
}
