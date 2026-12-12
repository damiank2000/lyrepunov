import {
  cutoffToFrequency,
  defaultEffect,
  EFFECT_TYPES,
  isLfoEffect,
  LFO_EFFECT_RATES,
  LFO_WAVES,
  LFO_WAVE_LABELS,
  MAX_EFFECTS,
  type EffectSlot,
  type EffectType,
  DEFAULT_MELODY_VOICE,
  DEFAULT_MIX,
  DEFAULT_NOISE_VOICE,
  DEFAULT_PAD_VOICE,
  NOISE_COLORS,
  PAD_CHORDS,
  type PadChord,
  type PadVoice,
  type NoiseColor,
  type NoiseVoice,
  ENVELOPE_SCALE_RANGE,
  FILTER_TYPES,
  LAYER_LABELS,
  MAX_NAME_LENGTH,
  NEUTRAL_CUTOFF,
  OCTAVE_RANGE,
  SLOPES,
  WAVEFORMS,
  type ChannelMix,
  type FilterType,
  type InstrumentConfig,
  type LfoRate,
  type LfoWave,
  type MelodyVoice,
  type Slope,
  type Waveform,
} from "../audio/mix";
import { EnvelopeGraph } from "./EnvelopeGraph";
import { Select, Slider } from "./controls";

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

const sameEffects = (a: EffectSlot[], b: EffectSlot[]) => a.length === b.length && a.every((e, i) => e.type === b[i].type && e.amount === b[i].amount);

// Volume lives in the layer rows above the mixer, so strips ignore it for "changed" and reset.
// Effects are a list, compared on their own, so a chain that was emptied again isn't "changed".
const withoutVolume = ({ volume, effects, ...rest }: ChannelMix) => rest;

interface Props {
  instruments: InstrumentConfig[];
  onChange: (instruments: InstrumentConfig[]) => void;
  onRemove: (id: string) => void;
  onMove: (id: string, by: -1 | 1) => void;
  /** Structure (0..1), which sets the base attack and release times the envelope scales. */
  structure: number;
}

/** The DOM id of an instrument's strip, so the instrument list can open it. */
export const stripId = (instrumentId: string) => `strip-${instrumentId}`;

/** One collapsible strip per instrument. */
export function MixerPanel({ instruments, onChange, onRemove, onMove, structure }: Props) {
  return (
    <div className="mixer">
      {instruments.length === 0 && <p className="hint">No instruments. Add one with the + buttons above.</p>}
      {instruments.map((inst, index) => (
        <Strip
          key={inst.id}
          inst={inst}
          structure={structure}
          canMoveUp={index > 0}
          canMoveDown={index < instruments.length - 1}
          onMove={(by) => onMove(inst.id, by)}
          onRemove={() => onRemove(inst.id)}
          onChange={(next) => onChange(instruments.map((i) => (i.id === inst.id ? next : i)))}
        />
      ))}
    </div>
  );
}

interface StripProps {
  inst: InstrumentConfig;
  structure: number;
  onRemove: () => void;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onMove: (by: -1 | 1) => void;
  onChange: (inst: InstrumentConfig) => void;
}

/** One instrument's strip: synth (melody), filter, effect and level. */
function Strip({ inst, structure, onRemove, canMoveUp, canMoveDown, onMove, onChange }: StripProps) {
  const layer = inst.type;
  const c = inst.mix;
  const isMelody = layer === "melody";
  const melodyVoice = inst.voice ?? DEFAULT_MELODY_VOICE;
  const noise = inst.noise ?? DEFAULT_NOISE_VOICE;
  const setNoise = (patch: Partial<NoiseVoice>) => onChange({ ...inst, noise: { ...noise, ...patch } });
  const set = (patch: Partial<ChannelMix>) => onChange({ ...inst, mix: { ...c, ...patch } });
  const setVoice = (patch: Partial<MelodyVoice>) => onChange({ ...inst, voice: { ...melodyVoice, ...patch } });
  const isNoise = layer === "noise";
  const isPad = layer === "pad";
  const pad = inst.pad ?? DEFAULT_PAD_VOICE;
  const setPad = (patch: Partial<PadVoice>) => onChange({ ...inst, pad: { ...pad, ...patch } });
  const setEffects = (effects: EffectSlot[]) => set({ effects });
  const patchEffect = (i: number, patch: Partial<EffectSlot>) => setEffects(c.effects.map((e, j) => (j === i ? { ...e, ...patch } : e)));
  const changed =
    !sameAs(withoutVolume(c), withoutVolume(DEFAULT_MIX[layer])) ||
    !sameEffects(c.effects, DEFAULT_MIX[layer].effects) ||
    (isMelody && !sameAs(melodyVoice, DEFAULT_MELODY_VOICE)) ||
    (isNoise && !sameAs(noise, DEFAULT_NOISE_VOICE)) ||
    (isPad && !sameAs(pad, DEFAULT_PAD_VOICE)) ||
    inst.structure !== 0 ||
    inst.timing !== 0 ||
    inst.octave !== 0;
  const reset = () =>
    onChange({
      ...inst,
      mix: { ...DEFAULT_MIX[layer], volume: c.volume },
      structure: 0,
      timing: 0,
      octave: 0,
      ...(isMelody ? { voice: DEFAULT_MELODY_VOICE } : {}),
      ...(isNoise ? { noise: DEFAULT_NOISE_VOICE } : {}),
      ...(isPad ? { pad: DEFAULT_PAD_VOICE } : {}),
    });
  return (
        <details id={stripId(inst.id)} className={`strip layer-${layer}`}>
          <summary>
            <span className="strip-dot" />
            <span className="strip-name">{inst.name}</span>
            <span className="strip-summary">
              {isNoise && <span className="strip-fx">{noise.color}</span>}
              {isPad && pad.chord !== "Auto" && <span className="strip-fx">{pad.chord}</span>}
              {!isMelody && inst.octave !== 0 && <span className="strip-fx">{`Octave ${inst.octave > 0 ? "+" : "−"}${Math.abs(inst.octave)}`}</span>}
              {inst.structure !== 0 && <span className="strip-fx">Own structure</span>}
              {inst.timing !== 0 && <span className="strip-fx">Timing</span>}
              {isMelody && melodyVoice.waveform !== "Auto" && <span className="strip-fx">{melodyVoice.waveform}</span>}
              {isMelody && melodyVoice.octave !== 0 && <span className="strip-fx">{`Octave ${melodyVoice.octave > 0 ? "+" : "−"}${Math.abs(melodyVoice.octave)}`}</span>}
              {isMelody && (melodyVoice.attack !== 0 || melodyVoice.decay !== 0 || melodyVoice.sustain !== DEFAULT_MELODY_VOICE.sustain || melodyVoice.release !== 0) && (
                <span className="strip-fx">Envelope</span>
              )}
              {c.effects.map((e, i) => (
                <span key={i} className="strip-fx">
                  {e.type}
                </span>
              ))}
              {changed && <span className="strip-changed" title="Changed from default" />}
            </span>
          </summary>
          <div className="strip-body">
        <fieldset className="strip-group">
          <legend>Instrument</legend>
          <label className="text-field">
            <span>Name</span>
            <input
              value={inst.name}
              maxLength={MAX_NAME_LENGTH}
              onChange={(e) => onChange({ ...inst, name: e.target.value })}
              // An empty name would leave a nameless button, so it goes back to the type's own
              onBlur={() => !inst.name.trim() && onChange({ ...inst, name: LAYER_LABELS[inst.type] })}
            />
          </label>
          <Slider
            label="Structure"
            value={inst.structure}
            min={-1}
            max={1}
            step={0.01}
            format={(v) => (Math.abs(v) < 0.005 ? "Follows" : `${v > 0 ? "+" : "−"}${Math.round(Math.abs(v) * 100)}%`)}
            ends={["Looser", "Tighter"]}
            hint="Added to the main Musical structure, for this instrument only"
            onChange={(structure) => onChange({ ...inst, structure })}
          />
          <Slider
            label="Timing"
            value={inst.timing}
            min={-1}
            max={1}
            step={0.01}
            format={(v) => (Math.abs(v) < 0.005 ? "On the beat" : `${Math.round(Math.abs(v) * 50)}% ${v < 0 ? "early" : "late"}`)}
            ends={["Pushing", "Laid back"]}
            hint="Shifts every note by up to half a sixteenth"
            onChange={(timing) => onChange({ ...inst, timing })}
          />
          {(layer === "bass" || layer === "texture" || layer === "pad") && (
            <Slider
              label="Octave"
              value={inst.octave}
              min={OCTAVE_RANGE[0]}
              max={OCTAVE_RANGE[1]}
              step={1}
              format={formatOctave}
              ends={["Lower", "Higher"]}
              hint={layer === "texture" ? "Moves the grains (not the drone)" : undefined}
              onChange={(octave) => onChange({ ...inst, octave })}
            />
          )}
        </fieldset>

        {isPad && (
          <fieldset className="strip-group">
            <legend>Pad</legend>
            <Select
              label="Chord"
              value={pad.chord}
              options={PAD_CHORDS.map((c) => ({
                value: c as PadChord,
                label: { Auto: "Auto (richer as chaos rises)", Open: "Open (root and fifth, wide)", Triad: "Triad", Seventh: "Seventh", Ninth: "Ninth" }[c],
              }))}
              onChange={(chord) => setPad({ chord })}
            />
            <p className="hint">Follows the bass's chord (or the garden's, with no bass). A chord holds for at least a bar.</p>
          </fieldset>
        )}

        {isNoise && (
          <fieldset className="strip-group">
            <legend>Noise</legend>
            <Select
              label="Colour"
              value={noise.color}
              options={NOISE_COLORS.map((n) => ({ value: n as NoiseColor, label: n === "Brown" ? "Brown (deep rumble)" : n === "Pink" ? "Pink (natural, like rain)" : "White (bright hiss)" }))}
              onChange={(color) => setNoise({ color })}
            />
            <Slider
              label="Movement"
              value={noise.movement}
              min={0}
              max={1}
              step={0.01}
              format={(v) => (v === 0 ? "Steady" : pct(v))}
              ends={["Steady", "Sweeping"]}
              hint="How far the garden's orbit sweeps its brightness and swells its level"
              onChange={(movement) => setNoise({ movement })}
            />
          </fieldset>
        )}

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
                  onChange={(filterType) => set({ filterType, cutoff: NEUTRAL_CUTOFF[filterType] })}
                />
                <Select
                  label="Slope"
                  value={c.slope}
                  options={SLOPES.map((sl) => ({ value: sl as Slope, label: `${sl} dB/oct` }))}
                  onChange={(slope) => set({ slope })}
                />
              </div>
              <Slider label="Cutoff" value={c.cutoff} min={0} max={1} step={0.005} format={formatHz} onChange={(cutoff) => set({ cutoff })} />
              <Slider
                label="Resonance"
                value={c.resonance}
                min={0}
                max={1}
                step={0.01}
                format={pct}
                ends={["Smooth", "Squelchy"]}
                onChange={(resonance) => set({ resonance })}
              />
              <p className="hint">For a sweeping filter, add a Filter sweep in Effects.</p>
            </fieldset>

            <fieldset className="strip-group">
              <legend>Effects</legend>
              {c.effects.length === 0 && <p className="hint">No effects. They run in order, top to bottom, before the filter.</p>}
              {c.effects.map((fx, i) => (
                <div key={i} className="effect-slot">
                  <div className="row even">
                    <Select
                      label={`Effect ${i + 1}`}
                      value={fx.type}
                      options={EFFECT_TYPES.map((t) => ({ value: t as EffectType, label: t }))}
                      // A new type starts from its own defaults: the settings of the old one may not apply
                      onChange={(type) => setEffects(c.effects.map((e, j) => (j === i ? defaultEffect(type) : e)))}
                    />
                    <div className="effect-buttons">
                      <button
                        className="secondary icon"
                        disabled={i === 0}
                        title="Move earlier in the chain"
                        aria-label={`Move effect ${i + 1} earlier`}
                        onClick={() => {
                          const next = [...c.effects];
                          [next[i - 1], next[i]] = [next[i], next[i - 1]];
                          setEffects(next);
                        }}
                      >
                        ▲
                      </button>
                      <button
                        className="secondary icon"
                        disabled={i === c.effects.length - 1}
                        title="Move later in the chain"
                        aria-label={`Move effect ${i + 1} later`}
                        onClick={() => {
                          const next = [...c.effects];
                          [next[i], next[i + 1]] = [next[i + 1], next[i]];
                          setEffects(next);
                        }}
                      >
                        ▼
                      </button>
                      <button
                        className="secondary icon"
                        title="Remove this effect"
                        aria-label={`Remove effect ${i + 1}`}
                        onClick={() => setEffects(c.effects.filter((_, j) => j !== i))}
                      >
                        ✕
                      </button>
                    </div>
                  </div>
                  {fx.type === "Filter sweep" && (
                    <>
                      <div className="row even">
                        <Select
                          label="Filter"
                          value={fx.filterType ?? "lowpass"}
                          options={FILTER_TYPES.map((t) => ({ value: t, label: FILTER_LABELS[t] }))}
                          // A sweep is centred on its cutoff, so each type starts from the middle of the range
                          onChange={(filterType) => patchEffect(i, { filterType, cutoff: 0.5 })}
                        />
                        <Select
                          label="Slope"
                          value={fx.slope ?? 12}
                          options={SLOPES.map((sl) => ({ value: sl as Slope, label: `${sl} dB/oct` }))}
                          onChange={(slope) => patchEffect(i, { slope })}
                        />
                      </div>
                      <Slider label="Centre" value={fx.cutoff ?? 0.5} min={0} max={1} step={0.005} format={formatHz} onChange={(cutoff) => patchEffect(i, { cutoff })} />
                      <Slider
                        label="Resonance"
                        value={fx.resonance ?? 0.3}
                        min={0}
                        max={1}
                        step={0.01}
                        format={pct}
                        ends={["Smooth", "Squelchy"]}
                        onChange={(resonance) => patchEffect(i, { resonance })}
                      />
                    </>
                  )}
                  {isLfoEffect(fx.type) && (
                    <div className="row even">
                      <Select
                        label="Rate"
                        value={fx.rate ?? "1 bar"}
                        options={LFO_EFFECT_RATES.map((r) => ({ value: r as LfoRate, label: r }))}
                        onChange={(rate) => patchEffect(i, { rate })}
                      />
                      <Select
                        label="Wave"
                        value={fx.wave ?? "sine"}
                        options={LFO_WAVES.map((w) => ({ value: w as LfoWave, label: LFO_WAVE_LABELS[w] }))}
                        onChange={(wave) => patchEffect(i, { wave })}
                      />
                    </div>
                  )}
                  <Slider
                    label={isLfoEffect(fx.type) ? "Depth" : "Amount"}
                    value={fx.amount}
                    min={0}
                    max={1}
                    step={0.01}
                    format={pct}
                    onChange={(amount) => patchEffect(i, { amount })}
                  />
                </div>
              ))}
              <button
                className="secondary"
                disabled={c.effects.length >= MAX_EFFECTS}
                onClick={() => setEffects([...c.effects, defaultEffect(EFFECT_TYPES.find((t) => !c.effects.some((e) => e.type === t)) ?? EFFECT_TYPES[0])])}
              >
                {c.effects.length >= MAX_EFFECTS ? `Effects full (${MAX_EFFECTS})` : "+ Add effect"}
              </button>
            </fieldset>

            <fieldset className="strip-group">
              <legend>Level</legend>
              <Slider label="Pan" value={c.pan} min={-1} max={1} step={0.05} format={formatPan} onChange={(pan) => set({ pan })} />
              <Slider label="Reverb send" value={c.reverb} min={0} max={1} step={0.01} format={pct} onChange={(reverb) => set({ reverb })} />
              <Slider label="Delay send" value={c.delay} min={0} max={1} step={0.01} format={pct} onChange={(delay) => set({ delay })} />
            </fieldset>

            <button className="secondary" disabled={!changed} onClick={reset}>
              Reset {inst.name}
            </button>

            <div className="row even">
              <button className="secondary" disabled={!canMoveUp} onClick={() => onMove(-1)} title="Move up the list">
                ▲ Move up
              </button>
              <button className="secondary" disabled={!canMoveDown} onClick={() => onMove(1)} title="Move down the list">
                ▼ Move down
              </button>
            </div>
            <button className="secondary" onClick={onRemove}>
              Remove {inst.name || LAYER_LABELS[inst.type]}
            </button>
          </div>
        </details>
  );
}
