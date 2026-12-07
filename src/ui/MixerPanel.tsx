import {
  CHARACTERS,
  cutoffToFrequency,
  DEFAULT_MELODY_VOICE,
  DEFAULT_MIX,
  ENVELOPE_SCALE_RANGE,
  FILTER_TYPES,
  LAYERS,
  LFO_RATES,
  NEUTRAL_CUTOFF,
  OCTAVE_RANGE,
  SLOPES,
  WAVEFORMS,
  type ChannelMix,
  type Character,
  type FilterType,
  type Layer,
  type LfoRate,
  type MelodyVoice,
  type Mix,
  type Slope,
  type Waveform,
} from "../audio/mix";
import { EnvelopeGraph } from "./EnvelopeGraph";
import { Select, Slider } from "./controls";

const LABELS: Record<Layer, string> = { bass: "Bass", melody: "Melody", percussion: "Percussion", texture: "Texture" };
const FILTER_LABELS: Record<FilterType, string> = { lowpass: "Low-pass", highpass: "High-pass", bandpass: "Band-pass" };

const pct = (v: number) => `${Math.round(v * 100)}%`;
/** An envelope time scale: 0 is "as Structure sets it", otherwise a multiple of it. */
const formatOctave = (v: number) => (v === 0 ? "Default" : `${v > 0 ? "+" : "−"}${Math.abs(v)} ${Math.abs(v) === 1 ? "octave" : "octaves"}`);
const formatScale = (v: number) => (Math.abs(v) < 0.005 ? "Auto" : `×${Math.pow(ENVELOPE_SCALE_RANGE, v).toFixed(2)}`);
const formatPan = (v: number) => (Math.abs(v) < 0.005 ? "Centre" : `${Math.round(Math.abs(v) * 100)}% ${v < 0 ? "L" : "R"}`);
const formatHz = (cutoff: number) => {
  const f = cutoffToFrequency(cutoff);
  return f < 1000 ? `${Math.round(f)} Hz` : `${(f / 1000).toFixed(f < 10000 ? 1 : 0)} kHz`;
};

const sameAs = <T extends object>(a: T, b: T) => (Object.keys(b) as (keyof T)[]).every((k) => a[k] === b[k]);

// Volume lives in the layer rows above the mixer, so strips ignore it for "changed" and reset
const withoutVolume = ({ volume, ...rest }: ChannelMix) => rest;

interface Props {
  mix: Mix;
  melodyVoice: MelodyVoice;
  onChange: (mix: Mix) => void;
  onMelodyVoiceChange: (voice: MelodyVoice) => void;
  /** Structure (0..1), which sets the base attack and release times the envelope scales. */
  structure: number;
}

/** One collapsible strip per layer: synth (melody), filter, effect and level. */
export function MixerPanel({ mix, melodyVoice, onChange, onMelodyVoiceChange, structure }: Props) {
  const set = (layer: Layer, patch: Partial<ChannelMix>) => onChange({ ...mix, [layer]: { ...mix[layer], ...patch } });
  const setVoice = (patch: Partial<MelodyVoice>) => onMelodyVoiceChange({ ...melodyVoice, ...patch });

  return (
    <div className="mixer">
      {LAYERS.map((layer) => {
        const c = mix[layer];
        const isMelody = layer === "melody";
        const changed = !sameAs(withoutVolume(c), withoutVolume(DEFAULT_MIX[layer])) || (isMelody && !sameAs(melodyVoice, DEFAULT_MELODY_VOICE));
        const reset = () => {
          onChange({ ...mix, [layer]: { ...DEFAULT_MIX[layer], volume: c.volume } });
          if (isMelody) onMelodyVoiceChange(DEFAULT_MELODY_VOICE);
        };
        return (
          <details key={layer} className={`strip layer-${layer}`}>
            <summary>
              <span className="strip-dot" />
              <span className="strip-name">{LABELS[layer]}</span>
              <span className="strip-summary">
                {isMelody && melodyVoice.waveform !== "Auto" && <span className="strip-fx">{melodyVoice.waveform}</span>}
                {isMelody && melodyVoice.octave !== 0 && <span className="strip-fx">{`Octave ${melodyVoice.octave > 0 ? "+" : "−"}${Math.abs(melodyVoice.octave)}`}</span>}
                {isMelody && (melodyVoice.attack !== 0 || melodyVoice.decay !== 0 || melodyVoice.sustain !== DEFAULT_MELODY_VOICE.sustain || melodyVoice.release !== 0) && (
                  <span className="strip-fx">Envelope</span>
                )}
                {c.lfoRate !== "Off" && <span className="strip-fx">Sweep</span>}
                {c.character !== "None" && <span className="strip-fx">{c.character}</span>}
                {changed && <span className="strip-changed" title="Changed from default" />}
              </span>
            </summary>
            <div className="strip-body">
              {isMelody && (
                <fieldset className="strip-group">
                  <legend>Synth</legend>
                  <Select
                    label="Waveform"
                    value={melodyVoice.waveform}
                    options={WAVEFORMS.map((w) => ({ value: w as Waveform, label: w === "Auto" ? "Auto (set by Structure)" : w }))}
                    onChange={(waveform) => setVoice({ waveform })}
                  />
                  <Slider
                    label="Octave"
                    value={melodyVoice.octave}
                    min={OCTAVE_RANGE[0]}
                    max={OCTAVE_RANGE[1]}
                    step={1}
                    format={formatOctave}
                    ends={["Lower", "Higher"]}
                    hint="Moves the whole melody up or down in whole octaves"
                    onChange={(octave) => setVoice({ octave })}
                  />
                  <Slider
                    label="Filter envelope"
                    value={melodyVoice.envAmount}
                    min={0}
                    max={1}
                    step={0.01}
                    format={(v) => (v === 0 ? "Off" : pct(v))}
                    hint="Each note opens and closes its own filter"
                    onChange={(envAmount) => setVoice({ envAmount })}
                  />
                  {melodyVoice.envAmount > 0 && (
                    <Slider
                      label="Filter decay"
                      value={melodyVoice.envDecay}
                      min={0}
                      max={1}
                      step={0.01}
                      format={(v) => `${Math.round(50 * Math.pow(30, v))} ms`}
                      ends={["Pluck", "Swell"]}
                      onChange={(envDecay) => setVoice({ envDecay })}
                    />
                  )}
                </fieldset>
              )}

              {isMelody && (
                <fieldset className="strip-group">
                  <legend>Volume envelope</legend>
                  <EnvelopeGraph structure={structure} voice={melodyVoice} />
                  <Slider
                    label="Attack"
                    value={melodyVoice.attack}
                    min={-1}
                    max={1}
                    step={0.01}
                    format={formatScale}
                    ends={["Snappier", "Softer"]}
                    hint="How quickly each note fades in, relative to Structure"
                    onChange={(attack) => setVoice({ attack })}
                  />
                  <Slider
                    label="Decay"
                    value={melodyVoice.decay}
                    min={-1}
                    max={1}
                    step={0.01}
                    format={formatScale}
                    ends={["Quicker", "Slower"]}
                    hint="How long a note takes to fall from its peak to the sustain level"
                    onChange={(decay) => setVoice({ decay })}
                  />
                  <Slider
                    label="Sustain"
                    value={melodyVoice.sustain}
                    min={0}
                    max={1}
                    step={0.01}
                    format={pct}
                    ends={["Pluck", "Held"]}
                    hint="The level a note holds while it lasts"
                    onChange={(sustain) => setVoice({ sustain })}
                  />
                  <Slider
                    label="Release"
                    value={melodyVoice.release}
                    min={-1}
                    max={1}
                    step={0.01}
                    format={formatScale}
                    ends={["Shorter", "Longer"]}
                    hint="How long each note rings after it ends (capped at 3 s)"
                    onChange={(release) => setVoice({ release })}
                  />
                </fieldset>
              )}

              <fieldset className="strip-group">
                <legend>Filter</legend>
                <div className="row even">
                  <Select
                    label="Type"
                    value={c.filterType}
                    options={FILTER_TYPES.map((t) => ({ value: t, label: FILTER_LABELS[t] }))}
                    // Each type starts from its neutral cutoff, so switching never silences the layer
                    onChange={(filterType) => set(layer, { filterType, cutoff: NEUTRAL_CUTOFF[filterType] })}
                  />
                  <Select
                    label="Slope"
                    value={c.slope}
                    options={SLOPES.map((sl) => ({ value: sl as Slope, label: `${sl} dB/oct` }))}
                    onChange={(slope) => set(layer, { slope })}
                  />
                </div>
                <Slider label="Cutoff" value={c.cutoff} min={0} max={1} step={0.005} format={formatHz} onChange={(cutoff) => set(layer, { cutoff })} />
                <Slider
                  label="Resonance"
                  value={c.resonance}
                  min={0}
                  max={1}
                  step={0.01}
                  format={pct}
                  ends={["Smooth", "Squelchy"]}
                  onChange={(resonance) => set(layer, { resonance })}
                />
                <div className="row even">
                  <Select
                    label="Sweep"
                    value={c.lfoRate}
                    options={(Object.keys(LFO_RATES) as LfoRate[]).map((r) => ({ value: r, label: r }))}
                    onChange={(lfoRate) => set(layer, { lfoRate })}
                  />
                  {c.lfoRate !== "Off" && (
                    <Slider label="Depth" value={c.lfoDepth} min={0} max={1} step={0.01} format={pct} onChange={(lfoDepth) => set(layer, { lfoDepth })} />
                  )}
                </div>
              </fieldset>

              <fieldset className="strip-group">
                <legend>Effect</legend>
                <Select
                  label="Character"
                  value={c.character}
                  options={CHARACTERS.map((ch) => ({ value: ch as Character, label: ch }))}
                  onChange={(character) => set(layer, { character })}
                />
                {c.character !== "None" && (
                  <Slider label="Amount" value={c.amount} min={0} max={1} step={0.01} format={pct} onChange={(amount) => set(layer, { amount })} />
                )}
              </fieldset>

              <fieldset className="strip-group">
                <legend>Level</legend>
                <Slider label="Pan" value={c.pan} min={-1} max={1} step={0.05} format={formatPan} onChange={(pan) => set(layer, { pan })} />
                <Slider label="Reverb send" value={c.reverb} min={0} max={1} step={0.01} format={pct} onChange={(reverb) => set(layer, { reverb })} />
                <Slider label="Delay send" value={c.delay} min={0} max={1} step={0.01} format={pct} onChange={(delay) => set(layer, { delay })} />
              </fieldset>

              <button className="secondary" disabled={!changed} onClick={reset}>
                Reset {LABELS[layer]}
              </button>
            </div>
          </details>
        );
      })}
    </div>
  );
}
