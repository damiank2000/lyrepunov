import { useState, useSyncExternalStore } from "react";
import { BREAKS } from "../audio/breaks";
import { decodeSample } from "../audio/sampleLoader";
import { storeSample } from "../audio/sampleStore";
import { getSample, guessBars, MAX_SAMPLE_BYTES, putSample, sampleBankVersion, sampleId, subscribeSamples } from "../audio/samples";
import { LOOP_BARS, SLICE_COUNTS, type LoopBars, type SliceCount } from "../audio/slicing";
import {
  cutoffToFrequency,
  defaultEffect,
  DELAY_TIME_RANGE,
  isModulationEffect,
  MOD_FREQUENCY_RANGE,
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
  DEFAULT_SAMPLER_VOICE,
  type SamplerVoice,
  DEFAULT_ARP_VOICE,
  ARP_PATTERNS,
  ARP_RATES,
  ARP_SPAN_RANGE,
  type ArpPattern,
  type ArpRate,
  type ArpVoice,
  DEFAULT_TEXTURE_VOICE,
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
  PITCH_RANGE,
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

/** The biggest sample file accepted. */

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

// Volume lives in the instrument's row (its fader), so the settings ignore it for "changed" and reset.
// Effects are a list, compared on their own, so a chain that was emptied again isn't "changed".
const withoutVolume = ({ volume, effects, ...rest }: ChannelMix) => rest;

interface Props {
  inst: InstrumentConfig;
  /** Structure (0..1), which sets the base attack and release times the envelope scales. */
  structure: number;
  onRemove: () => void;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onMove: (by: -1 | 1) => void;
  onChange: (inst: InstrumentConfig) => void;
}

/**
 * Everything about one instrument except its row (name, mute, solo, fader): its own Structure and
 * timing, its voice, filter, effects and level, and at the bottom Reset, Move and Remove.
 * Shown under the instrument's row when that is expanded.
 */
export function InstrumentSettings({ inst, structure, onRemove, canMoveUp, canMoveDown, onMove, onChange }: Props) {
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
  const isArp = layer === "arpeggiator";
  const isSampler = layer === "sampler";
  const sampler = inst.sampler ?? DEFAULT_SAMPLER_VOICE;
  const setSampler = (patch: Partial<SamplerVoice>) => onChange({ ...inst, sampler: { ...sampler, ...patch } });
  const [sampleStatus, setSampleStatus] = useState<{ text: string; error?: boolean } | null>(null);
  useSyncExternalStore(subscribeSamples, sampleBankVersion); // re-draw when a kept sample finishes loading
  const customSample = getSample(sampler.customId);
  const loadSample = async (file: File) => {
    setSampleStatus({ text: "Loading…" });
    try {
      if (file.size > MAX_SAMPLE_BYTES) throw new Error("That file is too big (20 MB at most).");
      const bytes = await file.arrayBuffer();
      const { sample, seconds } = await decodeSample(bytes, file.name);
      const id = await sampleId(bytes);
      putSample(id, sample);
      // Kept in the browser, so it's still there next time
      const kept = await storeSample({ id, name: file.name, type: file.type, bytes });
      setSampleStatus(kept ? null : { text: "This browser wouldn't keep the sample, so it will be gone when the page closes.", error: true });
      setSampler({ sample: "custom", customId: id, customName: file.name, bars: guessBars(seconds) });
    } catch (e) {
      setSampleStatus({ text: e instanceof Error && e.message.startsWith("That") ? e.message : "That file couldn't be read as audio.", error: true });
    }
  };
  const arp = inst.arp ?? DEFAULT_ARP_VOICE;
  const setArp = (patch: Partial<ArpVoice>) => onChange({ ...inst, arp: { ...arp, ...patch } });
  const isTexture = layer === "texture";
  const texture = inst.texture ?? DEFAULT_TEXTURE_VOICE;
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
    (isArp && !sameAs(arp, DEFAULT_ARP_VOICE)) ||
    (isSampler && !sameAs(sampler, DEFAULT_SAMPLER_VOICE)) ||
    (isTexture && !sameAs(texture, DEFAULT_TEXTURE_VOICE)) ||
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
      ...(isTexture ? { texture: DEFAULT_TEXTURE_VOICE } : {}),
      ...(isPad ? { pad: DEFAULT_PAD_VOICE } : {}),
      ...(isArp ? { arp: DEFAULT_ARP_VOICE } : {}),
      ...(isSampler ? { sampler: DEFAULT_SAMPLER_VOICE } : {}),
    });
  return (
          <div className="strip-body">
        <fieldset className="strip-group">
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
          {(layer === "bass" || layer === "texture" || layer === "pad" || layer === "arpeggiator") && (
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

        {isSampler && (
          <fieldset className="strip-group">
            <legend>Sampler</legend>
            <Select
              label="Sample"
              value={sampler.sample}
              options={[
                ...BREAKS.map((b) => ({ value: b.id, label: b.label })),
                ...(customSample || sampler.sample === "custom" ? [{ value: "custom", label: customSample ? `Your sample: ${customSample.name}` : `Your sample${sampler.customName ? `: ${sampler.customName}` : ""} (not loaded)` }] : []),
              ]}
              onChange={(sample) => setSampler({ sample })}
            />
            <label className="secondary file-button" title="Load an audio file (wav, mp3, ogg…) of a loop, 30 seconds at most">
              Load your own sample…
              <input
                type="file"
                accept="audio/*"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (file) loadSample(file);
                }}
              />
            </label>
            {sampleStatus && <p className={`hint${sampleStatus.error ? " error" : ""}`}>{sampleStatus.text}</p>}
            {sampler.sample === "custom" && !customSample && (
              <p className="hint">This browser doesn't have your sample{sampler.customName ? ` “${sampler.customName}”` : ""} (samples are kept per browser, not in links), so the {BREAKS[0].label.split(" (")[0]} break plays instead. Load the file again, or import an export file that contains it.</p>
            )}
            {sampler.sample === "custom" && customSample && (
              <Select
                label="Length of the sample"
                value={sampler.bars}
                options={LOOP_BARS.map((b) => ({ value: b as LoopBars, label: `${b} bar${b === 1 ? "" : "s"}` }))}
                onChange={(bars) => setSampler({ bars })}
              />
            )}
            <Select
              label="Slices"
              value={sampler.slices}
              options={SLICE_COUNTS.map((n) => ({ value: n as SliceCount, label: `${n} slices` }))}
              onChange={(slices) => setSampler({ slices })}
            />
            <Slider
              label="Scramble"
              value={sampler.scramble}
              min={0}
              max={1}
              step={0.01}
              format={(v) => (v === 0 ? "In order" : pct(v))}
              ends={["In order", "Fractal"]}
              hint="How often the fractal replaces the loop's own slice: more as the garden gets more chaotic"
              onChange={(scramble) => setSampler({ scramble })}
            />
            <Slider
              label="Reverse"
              value={sampler.reverse}
              min={0}
              max={1}
              step={0.01}
              format={(v) => (v === 0 ? "Never" : pct(v))}
              ends={["Never", "Often"]}
              hint="How likely a slice is to play backwards: more as the garden gets more chaotic, and chosen by the fractal"
              onChange={(reverse) => setSampler({ reverse })}
            />
            <Slider
              label="Pitch"
              value={sampler.pitch}
              min={PITCH_RANGE[0]}
              max={PITCH_RANGE[1]}
              step={1}
              format={(v) => (v === 0 ? "Original" : `${v > 0 ? "+" : "−"}${Math.abs(v)} semitone${Math.abs(v) === 1 ? "" : "s"}`)}
              ends={["Lower", "Higher"]}
              hint="Pitches the sample up or down in semitones (12 is an octave). It changes the speed too, like a turntable, so slices get shorter or longer; the loop still lines up with the beat"
              onChange={(pitch) => setSampler({ pitch })}
            />
          </fieldset>
        )}

        {isArp && (
          <fieldset className="strip-group">
            <legend>Arpeggiator</legend>
            <Select
              label="Pattern"
              value={arp.pattern}
              options={ARP_PATTERNS.map((p) => ({ value: p as ArpPattern, label: p === "Auto" ? "Auto (the orbit chooses each bar)" : p }))}
              onChange={(pattern) => setArp({ pattern })}
            />
            <Select
              label="Rate"
              value={arp.rate}
              options={ARP_RATES.map((r) => ({ value: r as ArpRate, label: r === "Auto" ? "Auto (the orbit chooses each bar)" : r }))}
              onChange={(rate) => setArp({ rate })}
            />
            <Slider
              label="Range"
              value={arp.span}
              min={ARP_SPAN_RANGE[0]}
              max={ARP_SPAN_RANGE[1]}
              step={1}
              format={(v) => `${v} octave${v === 1 ? "" : "s"}`}
              ends={["Narrow", "Wide"]}
              hint="How many octaves the pattern climbs through"
              onChange={(span) => setArp({ span })}
            />
          </fieldset>
        )}

        {isTexture && (
          <fieldset className="strip-group">
            <legend>Texture</legend>
            <Slider
              label="Mix"
              value={texture.balance}
              min={0}
              max={1}
              step={0.01}
              format={(v) => (Math.abs(v - 0.5) < 0.005 ? "Equal" : v < 0.5 ? `${Math.round((0.5 - v) * 200)}% less twinkle` : `${Math.round((v - 0.5) * 200)}% less drone`)}
              ends={["Drone", "Twinkle"]}
              hint="The balance between the low drone (with its wind) and the twinkling grains"
              onChange={(balance) => onChange({ ...inst, texture: { balance } })}
            />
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
                    label={isLfoEffect(fx.type) ? "Depth" : fx.type === "Delay" ? "Echo" : isModulationEffect(fx.type) ? "Mix" : "Amount"}
                    value={fx.amount}
                    min={0}
                    max={1}
                    step={0.01}
                    format={pct}
                    ends={fx.type === "Delay" || isModulationEffect(fx.type) ? ["Dry", "Wet"] : undefined}
                    onChange={(amount) => patchEffect(i, { amount })}
                  />
                  {isModulationEffect(fx.type) && (
                    <>
                      {/* Rate is exponential: most of the useful range is slow */}
                      <Slider
                        label="Rate"
                        value={Math.log(( fx.frequency ?? 1) / MOD_FREQUENCY_RANGE[0]) / Math.log(MOD_FREQUENCY_RANGE[1] / MOD_FREQUENCY_RANGE[0])}
                        min={0}
                        max={1}
                        step={0.005}
                        format={() => `${(fx.frequency ?? 1) < 1 ? (fx.frequency ?? 1).toFixed(2) : (fx.frequency ?? 1).toFixed(1)} Hz`}
                        onChange={(p) => patchEffect(i, { frequency: Math.round(MOD_FREQUENCY_RANGE[0] * (MOD_FREQUENCY_RANGE[1] / MOD_FREQUENCY_RANGE[0]) ** p * 100) / 100 })}
                      />
                      <Slider label="Depth" value={fx.depth ?? 0.5} min={0} max={1} step={0.01} format={pct} onChange={(depth) => patchEffect(i, { depth })} />
                    </>
                  )}
                  {fx.type === "Delay" && (
                    <>
                      <Slider
                        label="Repeat"
                        value={fx.repeat ?? 0.4}
                        min={0}
                        max={1}
                        step={0.01}
                        format={pct}
                        ends={["Once", "Long trail"]}
                        onChange={(repeat) => patchEffect(i, { repeat })}
                      />
                      <Slider
                        label="Speed"
                        value={fx.time ?? 300}
                        min={DELAY_TIME_RANGE[0]}
                        max={DELAY_TIME_RANGE[1]}
                        step={5}
                        format={(ms) => `${Math.round(ms)} ms`}
                        onChange={(time) => patchEffect(i, { time })}
                      />
                    </>
                  )}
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
  );
}
