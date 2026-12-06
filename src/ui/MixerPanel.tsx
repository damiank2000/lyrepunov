import { CHARACTERS, DEFAULT_MIX, LAYERS, VOLUME_RANGE, type ChannelMix, type Character, type Layer, type Mix } from "../audio/mix";
import { Select, Slider } from "./controls";

const LABELS: Record<Layer, string> = { bass: "Bass", melody: "Melody", percussion: "Percussion", texture: "Texture" };

const pct = (v: number) => `${Math.round(v * 100)}%`;
const formatPan = (v: number) => (Math.abs(v) < 0.005 ? "Centre" : `${Math.round(Math.abs(v) * 100)}% ${v < 0 ? "L" : "R"}`);
const formatDb = (v: number) => `${v > 0 ? "+" : ""}${v} dB`;

function isDefault(c: ChannelMix, d: ChannelMix) {
  return (Object.keys(d) as (keyof ChannelMix)[]).every((k) => c[k] === d[k]);
}

interface Props {
  mix: Mix;
  onChange: (mix: Mix) => void;
}

/** One collapsible strip per layer: level, pan, sends, tone and a character effect. */
export function MixerPanel({ mix, onChange }: Props) {
  const set = (layer: Layer, patch: Partial<ChannelMix>) => onChange({ ...mix, [layer]: { ...mix[layer], ...patch } });

  return (
    <div className="mixer">
      {LAYERS.map((layer) => {
        const c = mix[layer];
        const changed = !isDefault(c, DEFAULT_MIX[layer]);
        return (
          <details key={layer} className={`strip layer-${layer}`}>
            <summary>
              <span className="strip-dot" />
              <span className="strip-name">{LABELS[layer]}</span>
              <span className="strip-summary">
                {c.character !== "None" && <span className="strip-fx">{c.character}</span>}
                {changed && <span className="strip-changed" title="Changed from default" />}
              </span>
            </summary>
            <div className="strip-body">
              <Slider
                label="Volume"
                value={c.volume}
                min={VOLUME_RANGE[0]}
                max={VOLUME_RANGE[1]}
                format={formatDb}
                onChange={(volume) => set(layer, { volume })}
              />
              <Slider label="Pan" value={c.pan} min={-1} max={1} step={0.05} format={formatPan} onChange={(pan) => set(layer, { pan })} />
              <Slider label="Reverb send" value={c.reverb} min={0} max={1} step={0.01} format={pct} onChange={(reverb) => set(layer, { reverb })} />
              <Slider label="Delay send" value={c.delay} min={0} max={1} step={0.01} format={pct} onChange={(delay) => set(layer, { delay })} />
              <Slider
                label="Tone"
                value={c.tone}
                min={0}
                max={1}
                step={0.01}
                format={(v) => (v >= 0.995 ? "Open" : pct(v))}
                ends={["Dark", "Open"]}
                onChange={(tone) => set(layer, { tone })}
              />
              <Select
                label="Character"
                value={c.character}
                options={CHARACTERS.map((ch) => ({ value: ch as Character, label: ch }))}
                onChange={(character) => set(layer, { character })}
              />
              {c.character !== "None" && (
                <Slider label="Amount" value={c.amount} min={0} max={1} step={0.01} format={pct} onChange={(amount) => set(layer, { amount })} />
              )}
              <button className="secondary" disabled={!changed} onClick={() => onChange({ ...mix, [layer]: DEFAULT_MIX[layer] })}>
                Reset {LABELS[layer]}
              </button>
            </div>
          </details>
        );
      })}
    </div>
  );
}
