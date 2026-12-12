import { useEffect, useRef, useState } from "react";
import type { ChaoticGarden } from "../audio/garden";
import { RangeInput } from "./controls";
import { InstrumentSettings } from "./InstrumentSettings";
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
  /** Asks to confirm, then removes. */
  onRemove: (id: string) => void;
  onVolume: (id: string, volume: number) => void;
  onAdd: (type: Layer) => void;
  /** Replaces an instrument with its edited self (its settings, from the expanded panel). */
  onChange: (instrument: InstrumentConfig) => void;
  onMove: (id: string, by: -1 | 1) => void;
  /** Structure (0..1), which sets the base attack and release times a melody's envelope scales. */
  structure: number;
}

/**
 * Each instrument is a block. Its row has two lines: first its name, a button that flashes when it
 * plays and expands the block when clicked, then Mute, Solo and Remove; second its volume fader (all
 * the way down is silent). Expanded, the block shows all of the instrument's other settings.
 */
export function LayerControls({ garden, muted, instruments, solo, onSolo, onToggle, onRemove, onVolume, onAdd, onChange, onMove, structure }: Props) {
  // Which instruments are expanded. Not remembered: a new session starts with all of them folded
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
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
      {instruments.map((inst, index) => {
        const { id, type, name, mix } = inst;
        const volume = mix.volume;
        const silent = muted[id] || volume <= VOLUME_OFF || (anySolo && !solo[id]);
        const open = !!expanded[id];
        const detailId = `instrument-${id}`;
        return (
          <div key={id} className={`instrument layer-${type}${open ? " open" : ""}`}>
          <div className={`layer-row layer-${type}${silent ? " silent" : ""}`}>
            <button
              ref={(el) => (refs.current[id] = el)}
              className={`layer${muted[id] ? " muted" : ""}`}
              title={open ? `Fold away ${name}'s settings` : `Show ${name}'s settings`}
              aria-expanded={open}
              aria-controls={open ? detailId : undefined}
              onClick={() => setExpanded((e) => ({ ...e, [id]: !e[id] }))}
            >
              <span className="led" />
              <span className="layer-name">{name}</span>
              <span className="layer-chevron" aria-hidden="true">
                ▸
              </span>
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
          {open && (
            <div id={detailId} className="instrument-detail">
              <InstrumentSettings
                inst={inst}
                structure={structure}
                canMoveUp={index > 0}
                canMoveDown={index < instruments.length - 1}
                onMove={(by) => onMove(id, by)}
                onRemove={() => onRemove(id)}
                onChange={onChange}
              />
            </div>
          )}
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
