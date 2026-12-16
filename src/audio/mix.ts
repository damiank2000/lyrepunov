import { isSampleId } from "./samples";
import { BREAK_IDS, DEFAULT_BREAK } from "./breaks";
import { LOOP_BARS, SLICE_COUNTS, type LoopBars, type SliceCount } from "./slicing";

/** Per-layer mixer and melody voice settings. Pure data, shared by the audio engine, UI and saved gardens. */

/** The kinds of instrument. (Named Layer from when these were four fixed layers.) */
export type Layer = "bass" | "melody" | "percussion" | "texture" | "noise" | "pad" | "arpeggiator" | "sampler";
export const LAYERS: Layer[] = ["bass", "melody", "percussion", "texture", "noise", "pad", "arpeggiator", "sampler"];
/** The four that every garden had before instruments were a list; version 1 gardens hold exactly these. */
export type LegacyLayer = Exclude<Layer, "noise" | "pad" | "arpeggiator" | "sampler">;
export const LEGACY_LAYERS: LegacyLayer[] = ["bass", "melody", "percussion", "texture"];
/** What each type is called by default. */
export const LAYER_LABELS: Record<Layer, string> = { bass: "Bass", melody: "Melody", percussion: "Percussion", texture: "Texture", noise: "Noise", pad: "Pad", arpeggiator: "Arpeggiator", sampler: "Sampler" };

export const EFFECT_TYPES = ["Chorus", "Phaser", "Distortion", "Bitcrusher", "Filter sweep", "Auto-pan", "Tremolo", "Delay"] as const;
export type EffectType = (typeof EFFECT_TYPES)[number];

/** The effects driven by an LFO (a low-frequency oscillator) whose rate follows the tempo. */
export const LFO_EFFECTS: readonly EffectType[] = ["Filter sweep", "Auto-pan", "Tremolo"];
export const isLfoEffect = (type: EffectType) => LFO_EFFECTS.includes(type);

/** Chorus and phaser: a modulation effect with a free rate in Hz, a depth and a wet/dry mix. */
export const MODULATION_EFFECTS: readonly EffectType[] = ["Chorus", "Phaser"];
export const isModulationEffect = (type: EffectType) => MODULATION_EFFECTS.includes(type);
/** The range of a modulation effect's rate, in Hz. */
export const MOD_FREQUENCY_RANGE = [0.05, 10] as const;

export const LFO_WAVES = ["sine", "triangle", "square"] as const;
export type LfoWave = (typeof LFO_WAVES)[number];
export const LFO_WAVE_LABELS: Record<LfoWave, string> = { sine: "Sine", triangle: "Triangle", square: "Square" };

/** How far a full-depth filter sweep reaches either side of its cutoff. */
export const LFO_MAX_OCTAVES = 3;

/** One effect in an instrument's chain. */
export interface EffectSlot {
  type: EffectType;
  /**
   * 0..1. How strongly the effect is applied (0 is dry). For the LFO effects (filter sweep, auto-pan,
   * tremolo) it is the depth of the sweep instead, and the effect is otherwise fully on.
   */
  amount: number;
  /** LFO effects only: how fast it cycles, as a note length at the garden's tempo. Never "Off". */
  rate?: LfoRate;
  /** LFO effects only: the shape of the sweep. */
  wave?: LfoWave;
  /** Filter sweep only: the filter that sweeps. */
  filterType?: FilterType;
  cutoff?: number; // 0..1, the middle of the sweep, exponential 20 Hz .. 20 kHz
  resonance?: number; // 0..1
  slope?: Slope;
  /** Chorus and phaser only: the rate of the modulation, in Hz. `amount` is their mix (wet/dry). */
  frequency?: number;
  /** Chorus and phaser only: how far it modulates, 0..1 (the phaser's is how many octaves it sweeps, up to 6). */
  depth?: number;
  /** Delay only: how many repeats, 0..1 (a few quiet ones up to a long trail). `amount` is its echo, the wet mix. */
  repeat?: number;
  /** Delay only: the time between repeats, in milliseconds (its speed). */
  time?: number;
}

/** The range of an effect delay's time between repeats, in milliseconds. */
export const DELAY_TIME_RANGE = [20, 1000] as const;

/** The most effects one instrument's chain holds. Each is a live audio node, so this is modest. */
export const MAX_EFFECTS = 4;
export const DEFAULT_EFFECT_AMOUNT = 0.5;

export const FILTER_TYPES = ["lowpass", "highpass", "bandpass"] as const;
export type FilterType = (typeof FILTER_TYPES)[number];

export const SLOPES = [12, 24] as const;
export type Slope = (typeof SLOPES)[number];

/**
 * LFO rates, as beats per cycle, so a sweep follows the tempo. "Off" is only used by gardens saved
 * when the filter's own sweep was a separate control; the LFO effects never use it.
 */
export const LFO_RATES = { Off: 0, "4 bars": 16, "2 bars": 8, "1 bar": 4, "½ note": 2, "¼ note": 1, "⅛ note": 0.5, "1/16 note": 0.25, "1/32 note": 0.125 } as const;
export type LfoRate = keyof typeof LFO_RATES;
/** The rates an LFO effect can run at. */
export const LFO_EFFECT_RATES = (Object.keys(LFO_RATES) as LfoRate[]).filter((r) => r !== "Off");
const isRate = (v: unknown): v is LfoRate => typeof v === "string" && Object.prototype.hasOwnProperty.call(LFO_RATES, v);

/** A new effect of `type` with its default settings. */
export function defaultEffect(type: EffectType): EffectSlot {
  switch (type) {
    case "Filter sweep":
      return { type, amount: 0.5, rate: "1 bar", wave: "sine", filterType: "lowpass", cutoff: 0.5, resonance: 0.3, slope: 12 };
    case "Auto-pan":
      return { type, amount: 0.7, rate: "½ note", wave: "sine" };
    case "Tremolo":
      return { type, amount: 0.5, rate: "⅛ note", wave: "sine" };
    // These defaults are the sound chorus and phaser always had, so gardens saved without them are unchanged
    case "Chorus":
      return { type, amount: DEFAULT_EFFECT_AMOUNT, frequency: 1.5, depth: 0.7 };
    case "Phaser":
      return { type, amount: DEFAULT_EFFECT_AMOUNT, frequency: 0.4, depth: 0.5 };
    case "Delay":
      return { type, amount: 0.35, repeat: 0.4, time: 300 };
    default:
      return { type, amount: DEFAULT_EFFECT_AMOUNT };
  }
}

export interface ChannelMix {
  volume: number; // dB, relative to the level Structure sets; VOLUME_OFF is silent
  pan: number; // -1 (left) .. 1 (right)
  reverb: number; // send, 0..1
  delay: number; // send, 0..1
  filterType: FilterType;
  cutoff: number; // 0..1, exponential 20 Hz .. 20 kHz
  resonance: number; // 0..1
  slope: Slope; // dB per octave
  /** The effect chain, in signal order (the first effect hears the instrument first). Empty is dry. */
  effects: EffectSlot[];
}

export type Mix = Record<LegacyLayer, ChannelMix>;

export const WAVEFORMS = ["Auto", "Sawtooth", "Square", "Pulse"] as const;
export type Waveform = (typeof WAVEFORMS)[number];

/** The melody synth's sound. "Auto" keeps the Structure-driven sine/triangle. */
export interface MelodyVoice {
  waveform: Waveform;
  octave: number; // whole octaves, -2..+2, added to the melody's home octave
  envAmount: number; // 0..1, per-note filter envelope (0 = filter fully open)
  envDecay: number; // 0..1, short pluck .. slow swell
  // Volume envelope (ADSR). Attack, decay and release are relative to the times Structure sets:
  // -1 .. +1 scales them by ¼× .. 4× (0 = as Structure sets them), within the limits below.
  attack: number;
  decay: number;
  sustain: number; // 0..1, the level held while the note lasts (0 = a pluck)
  release: number;
}

export const VOLUME_RANGE = [-40, 6] as const;
/** The fader's bottom position. It means silent, not just quiet. */
export const VOLUME_OFF = VOLUME_RANGE[0];

const flat: ChannelMix = {
  volume: 0,
  pan: 0,
  reverb: 0,
  delay: 0,
  filterType: "lowpass",
  cutoff: 1,
  resonance: 0,
  slope: 12,
  effects: [],
};

export const DEFAULT_MIX: Record<Layer, ChannelMix> = {
  bass: { ...flat, reverb: 0.05 },
  melody: { ...flat, reverb: 0.45, delay: 0.3 },
  percussion: { ...flat, reverb: 0.12 },
  texture: { ...flat, reverb: 0.8, delay: 0.15 },
  noise: { ...flat, reverb: 0.3 },
  pad: { ...flat, reverb: 0.55, delay: 0.1 },
  arpeggiator: { ...flat, reverb: 0.35, delay: 0.35 },
  sampler: { ...flat, reverb: 0.15, delay: 0.05 },
};

export const NOISE_COLORS = ["Brown", "Pink", "White"] as const;
export type NoiseColor = (typeof NOISE_COLORS)[number];

/** The noise instrument's sound. */
export interface NoiseVoice {
  color: NoiseColor;
  /** 0..1: how far the running orbit sweeps the noise's brightness and swells its level. 0 is a steady bed. */
  movement: number;
}
export const DEFAULT_NOISE_VOICE: NoiseVoice = { color: "Brown", movement: 0.5 };

/** The texture instrument's sound. */
export interface TextureVoice {
  /** 0..1: the mix between the drone (with its wind) at 0 and the twinkling grains at 1. In the middle both are as loud as they were before this was adjustable. */
  balance: number;
}
export const DEFAULT_TEXTURE_VOICE: TextureVoice = { balance: 0.5 };

/** How loud the drone and the grains are at a texture balance, each 0..1. The middle leaves both at full, and moving away turns the other down to silence. */
export function textureLevels(balance: number): { drone: number; grains: number } {
  return { drone: Math.min(1, 2 * (1 - balance)), grains: Math.min(1, 2 * balance) };
}

export const PAD_CHORDS = ["Auto", "Open", "Triad", "Seventh", "Ninth"] as const;
export type PadChord = (typeof PAD_CHORDS)[number];

/** The pad's sound. */
export interface PadVoice {
  /** Which tones the chord has. Auto adds colour (sevenths, ninths) as the garden gets more chaotic. */
  chord: PadChord;
}
export const DEFAULT_PAD_VOICE: PadVoice = { chord: "Auto" };

export const ARP_PATTERNS = ["Auto", "Up", "Down", "Up & down", "Random"] as const;
export type ArpPattern = (typeof ARP_PATTERNS)[number];
/** How often the arpeggiator plays a note, in sixteenth notes. Auto lets its orbit choose each bar. */
export const ARP_STEPS = { "¼ note": 4, "⅛ note": 2, "1/16 note": 1 } as const;
export const ARP_RATES = ["Auto", ...Object.keys(ARP_STEPS)] as ("Auto" | keyof typeof ARP_STEPS)[];
export type ArpRate = (typeof ARP_RATES)[number];
export const ARP_SPAN_RANGE = [1, 3] as const;

/** The arpeggiator's sound. */
export interface ArpVoice {
  /** The order the chord's notes are played in. Auto lets the arpeggiator's orbit choose each bar. */
  pattern: ArpPattern;
  rate: ArpRate;
  /** How many octaves the pattern climbs through, 1..3. */
  span: number;
}
export const DEFAULT_ARP_VOICE: ArpVoice = { pattern: "Auto", rate: "Auto", span: 2 };

/** The sampler's sound. */
export interface SamplerVoice {
  /** A built-in break's id, or "custom" for the sample the player loaded (which is not saved: see samples.ts). */
  sample: string;
  /** How many slices the loop is cut into. */
  slices: SliceCount;
  /** 0..1: how readily the fractal replaces the loop's own order. */
  scramble: number;
  /** 0..1: how readily slices play backwards (0 never). */
  reverse: number;
  /** Semitones the sample is pitched up (+) or down (-); it changes the speed with the pitch, like a turntable. */
  pitch: number;
  /** The id (see samples.ts) and file name of "Your sample"; empty when none. The audio itself is not in a garden. */
  customId: string;
  customName: string;
  /** The length of a custom sample in bars. (A built-in break has its own.) */
  bars: LoopBars;
}
export const DEFAULT_SAMPLER_VOICE: SamplerVoice = { sample: DEFAULT_BREAK, slices: 8, scramble: 0.5, reverse: 0, pitch: 0, customId: "", customName: "", bars: 1 };
export const PITCH_RANGE = [-12, 12] as const;

export const OCTAVE_RANGE = [-2, 2] as const;

export const DEFAULT_MELODY_VOICE: MelodyVoice = { waveform: "Auto", octave: 0, envAmount: 0, envDecay: 0.35, attack: 0, decay: 0, sustain: 0.3, release: 0 };

/** The widest the attack and release sliders scale Structure's times: ¼× at -1, 4× at +1. */
export const ENVELOPE_SCALE_RANGE = 4;
/** Seconds. Release is capped because a long release keeps every note's voice running, and each costs CPU. */
export const ATTACK_LIMITS = [0.002, 1.5] as const;
export const DECAY_LIMITS = [0.02, 1.5] as const;
export const RELEASE_LIMITS = [0.05, 3] as const;
/** The decay time at the slider's centre, whatever Structure is set to. */
export const BASE_DECAY_S = 0.2;

/**
 * The melody's volume envelope: times in seconds and the sustain level. Structure sets the attack
 * and release (slow and soft in Free-form, quick and tight in Melodic); the voice's settings scale
 * them, scale the fixed decay, and set the sustain level.
 */
export function melodyEnvelope(structure: number, voice: Pick<MelodyVoice, "attack" | "decay" | "sustain" | "release">) {
  const s = clamp01(structure);
  const scale = (base: number, amount: number, [min, max]: readonly [number, number]) =>
    Math.min(max, Math.max(min, base * Math.pow(ENVELOPE_SCALE_RANGE, amount)));
  return {
    attack: scale(0.25 + (0.01 - 0.25) * s, voice.attack, ATTACK_LIMITS),
    decay: scale(BASE_DECAY_S, voice.decay, DECAY_LIMITS),
    sustain: clamp01(voice.sustain),
    release: scale(2.5 + (0.35 - 2.5) * s, voice.release, RELEASE_LIMITS),
  };
}

/** The cutoff that leaves each filter type neutral, used when switching type. */
export const NEUTRAL_CUTOFF: Record<FilterType, number> = { lowpass: 1, highpass: 0, bandpass: 0.5 };

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/** Cutoff 0..1 to Hz on an exponential scale (20 Hz .. 20 kHz). */
export function cutoffToFrequency(cutoff: number): number {
  return 20 * Math.pow(1000, clamp01(cutoff));
}

/** Resonance 0..1 to filter Q. 24 dB filters stack two stages, so they peak lower. */
export function resonanceToQ(resonance: number, slope: Slope): number {
  const maxQ = slope === 24 ? 10 : 18;
  return 0.7 * Math.pow(maxQ / 0.7, clamp01(resonance));
}

/** Filter sweep frequency in Hz at a tempo; 0 when off. */
export function lfoFrequency(rate: LfoRate, bpm: number): number {
  const beats = LFO_RATES[rate];
  return beats ? bpm / 60 / beats : 0;
}

const num = (v: unknown, min: number, max: number, fallback: number) =>
  typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;

const oneOf = <T>(list: readonly T[], v: unknown, fallback: T): T => (list.includes(v as T) ? (v as T) : fallback);

const obj = (v: unknown) => (typeof v === "object" && v !== null ? v : {}) as Record<string, unknown>;

/**
 * Validates an untrusted effect chain. Unknown effects are dropped and the chain is capped. Mixes saved
 * when an instrument had a single `character` and `amount` become a chain of one (or none for "None").
 */
export function sanitizeEffects(c: Record<string, unknown>, fallback: EffectSlot[]): EffectSlot[] {
  if (Array.isArray(c.effects)) {
    const out: EffectSlot[] = [];
    for (const item of c.effects) {
      const slot = sanitizeEffectSlot(item);
      if (slot) out.push(slot);
      if (out.length === MAX_EFFECTS) break;
    }
    return out;
  }
  if (c.character === "None") return [];
  const slot = sanitizeEffectSlot({ type: c.character, amount: c.amount });
  return slot ? [slot] : fallback;
}

/** Validates one untrusted effect; null for anything that isn't one. Fields that don't apply to its type are left off. */
function sanitizeEffectSlot(item: unknown): EffectSlot | null {
  const o = obj(item);
  if (o.type === "Auto-filter") {
    // Auto-filter (a fixed, free-running sweep) became Filter sweep. This is its old sound, as near as it goes:
    // about 0.3 Hz (two bars at 120 bpm), a low-pass swept around 800 Hz by two octaves each way. Amount was its wet mix.
    if (!(num(o.amount, 0, 1, DEFAULT_EFFECT_AMOUNT) > 0)) return null;
    return { ...defaultEffect("Filter sweep"), amount: 0.67, rate: "2 bars", cutoff: 0.53, resonance: 0.1 };
  }
  // Tremolo was first called Volume sweep, and gardens saved then still say so
  const named = o.type === "Volume sweep" ? "Tremolo" : o.type;
  if (!EFFECT_TYPES.includes(named as EffectType)) return null;
  const type = named as EffectType;
  const d = defaultEffect(type);
  const slot: EffectSlot = { type, amount: num(o.amount, 0, 1, d.amount) };
  if (isModulationEffect(type)) {
    slot.frequency = num(o.frequency, MOD_FREQUENCY_RANGE[0], MOD_FREQUENCY_RANGE[1], d.frequency!);
    slot.depth = num(o.depth, 0, 1, d.depth!);
    return slot;
  }
  if (type === "Delay") {
    slot.repeat = num(o.repeat, 0, 1, d.repeat!);
    slot.time = num(o.time, DELAY_TIME_RANGE[0], DELAY_TIME_RANGE[1], d.time!);
    return slot;
  }
  if (!isLfoEffect(type)) return slot;
  slot.rate = isRate(o.rate) && o.rate !== "Off" ? o.rate : d.rate;
  slot.wave = oneOf(LFO_WAVES, o.wave, d.wave!);
  if (type === "Filter sweep") {
    slot.filterType = oneOf(FILTER_TYPES, o.filterType, d.filterType!);
    slot.cutoff = num(o.cutoff, 0, 1, d.cutoff!);
    slot.resonance = num(o.resonance, 0, 1, d.resonance!);
    slot.slope = oneOf(SLOPES, o.slope, d.slope!);
  }
  return slot;
}

/** Validates one untrusted channel's mix; anything missing or invalid falls back to `d`. */
export function sanitizeChannelMix(data: unknown, d: ChannelMix): ChannelMix {
  const c = obj(data);
  const mix: ChannelMix = {
    volume: num(c.volume, VOLUME_RANGE[0], VOLUME_RANGE[1], d.volume),
    pan: num(c.pan, -1, 1, d.pan),
    reverb: num(c.reverb, 0, 1, d.reverb),
    delay: num(c.delay, 0, 1, d.delay),
    filterType: oneOf(FILTER_TYPES, c.filterType, d.filterType),
    // Mixes saved before the full filter had a low-pass "tone" in the same 0..1 form
    cutoff: num(c.cutoff ?? c.tone, 0, 1, d.cutoff),
    resonance: num(c.resonance, 0, 1, d.resonance),
    slope: oneOf(SLOPES, c.slope, d.slope),
    effects: sanitizeEffects(c, d.effects),
  };
  // Before it was an effect, a strip's filter had its own tempo-synced sweep. Such a garden gets a Filter sweep
  // at the end of the chain that takes over the filter's settings, and the strip's own filter is left wide open,
  // so it sounds as it did. (If the chain is somehow already full, the sweep is dropped and the filter kept.)
  if (isRate(c.lfoRate) && c.lfoRate !== "Off" && mix.effects.length < MAX_EFFECTS) {
    const depth = num(c.lfoDepth, 0, 1, 0.5);
    if (depth > 0) {
      mix.effects = [
        ...mix.effects,
        { ...defaultEffect("Filter sweep"), amount: depth, rate: c.lfoRate, filterType: mix.filterType, cutoff: mix.cutoff, resonance: mix.resonance, slope: mix.slope },
      ];
      Object.assign(mix, { filterType: "lowpass", cutoff: NEUTRAL_CUTOFF.lowpass, resonance: 0, slope: 12 });
    }
  }
  return mix;
}

/** The four-channel mix saved before instruments were a list. Only used to migrate old gardens. */
export function sanitizeMix(data: unknown): Mix {
  const o = obj(data);
  const mix = {} as Mix;
  for (const layer of LEGACY_LAYERS) mix[layer] = sanitizeChannelMix(o[layer], DEFAULT_MIX[layer]);
  return mix;
}

export function sanitizeNoiseVoice(data: unknown): NoiseVoice {
  const o = obj(data);
  return { color: oneOf(NOISE_COLORS, o.color, DEFAULT_NOISE_VOICE.color), movement: num(o.movement, 0, 1, DEFAULT_NOISE_VOICE.movement) };
}

export function sanitizeTextureVoice(data: unknown): TextureVoice {
  return { balance: num(obj(data).balance, 0, 1, DEFAULT_TEXTURE_VOICE.balance) };
}

export function sanitizeArpVoice(data: unknown): ArpVoice {
  const o = obj(data);
  const d = DEFAULT_ARP_VOICE;
  return {
    pattern: oneOf(ARP_PATTERNS, o.pattern, d.pattern),
    rate: oneOf(ARP_RATES, o.rate, d.rate),
    span: Math.round(num(o.span, ARP_SPAN_RANGE[0], ARP_SPAN_RANGE[1], d.span)),
  };
}

export function sanitizeSamplerVoice(data: unknown): SamplerVoice {
  const o = obj(data);
  const d = DEFAULT_SAMPLER_VOICE;
  return {
    sample: o.sample === "custom" || (typeof o.sample === "string" && BREAK_IDS.includes(o.sample)) ? (o.sample as string) : d.sample,
    slices: oneOf(SLICE_COUNTS, o.slices, d.slices),
    scramble: num(o.scramble, 0, 1, d.scramble),
    reverse: num(o.reverse, 0, 1, d.reverse),
    pitch: Math.round(num(o.pitch, PITCH_RANGE[0], PITCH_RANGE[1], d.pitch)),
    customId: isSampleId(o.customId) ? o.customId : "",
    customName: typeof o.customName === "string" ? o.customName.slice(0, 80) : "",
    bars: oneOf(LOOP_BARS, o.bars, d.bars),
  };
}

export function sanitizePadVoice(data: unknown): PadVoice {
  return { chord: oneOf(PAD_CHORDS, obj(data).chord, DEFAULT_PAD_VOICE.chord) };
}

export function sanitizeMelodyVoice(data: unknown): MelodyVoice {
  const o = obj(data);
  const d = DEFAULT_MELODY_VOICE;
  return {
    // Supersaw was removed (it was the most expensive voice); gardens that used it get the nearest, Sawtooth
    waveform: o.waveform === "Supersaw" ? "Sawtooth" : oneOf(WAVEFORMS, o.waveform, d.waveform),
    octave: Math.round(num(o.octave, OCTAVE_RANGE[0], OCTAVE_RANGE[1], d.octave)),
    envAmount: num(o.envAmount, 0, 1, d.envAmount),
    envDecay: num(o.envDecay, 0, 1, d.envDecay),
    attack: num(o.attack, -1, 1, d.attack),
    decay: num(o.decay, -1, 1, d.decay),
    sustain: num(o.sustain, 0, 1, d.sustain),
    release: num(o.release, -1, 1, d.release),
  };
}

/**
 * One instrument in the garden: its type decides how it plays, the rest is its own settings.
 * Ids are stable for the life of the instrument (they key mutes and the audio graph); names are
 * only for display, so two instruments may share one.
 */
export interface InstrumentConfig {
  id: string;
  type: Layer;
  name: string;
  mix: ChannelMix;
  /**
   * Added to the garden's Structure for this instrument (-1..1, the sum clamped to 0..1), so one
   * instrument can be looser or tighter than the rest. 0 follows Structure.
   */
  structure: number;
  /** Plays early (-1) or late (+1) by up to half a sixteenth note. */
  timing: number;
  /** Whole octaves, -2..+2. Used by bass and texture; a melody's is in its voice. */
  octave: number;
  /** Melody instruments only. */
  voice?: MelodyVoice;
  /** Noise instruments only. */
  noise?: NoiseVoice;
  /** Texture instruments only. */
  texture?: TextureVoice;
  /** Pad instruments only. */
  pad?: PadVoice;
  /** Arpeggiator instruments only. */
  arp?: ArpVoice;
  /** Sampler instruments only. */
  sampler?: SamplerVoice;
}

export const MAX_NAME_LENGTH = 24;

/** A new instrument of `type` with default settings. */
export function newInstrument(type: Layer, id: string, name = LAYER_LABELS[type]): InstrumentConfig {
  return {
    id,
    type,
    name,
    mix: DEFAULT_MIX[type],
    structure: 0,
    timing: 0,
    octave: 0,
    ...(type === "melody" ? { voice: DEFAULT_MELODY_VOICE } : {}),
    ...(type === "noise" ? { noise: DEFAULT_NOISE_VOICE } : {}),
    ...(type === "texture" ? { texture: DEFAULT_TEXTURE_VOICE } : {}),
    ...(type === "pad" ? { pad: DEFAULT_PAD_VOICE } : {}),
    ...(type === "arpeggiator" ? { arp: DEFAULT_ARP_VOICE } : {}),
    ...(type === "sampler" ? { sampler: DEFAULT_SAMPLER_VOICE } : {}),
  };
}

/** The garden every new session starts with: one of each type. Their ids are the old layer names. */
export const DEFAULT_INSTRUMENTS: InstrumentConfig[] = LEGACY_LAYERS.map((type) => newInstrument(type, type));

/** Gardens saved before instruments were a list had one mix per layer and one melody voice. */
export function instrumentsFromLegacy(mix: unknown, melodyVoice: unknown): InstrumentConfig[] {
  const m = sanitizeMix(mix);
  return LEGACY_LAYERS.map((type) => ({
    ...newInstrument(type, type),
    mix: m[type],
    ...(type === "melody" ? { voice: sanitizeMelodyVoice(melodyVoice) } : {}),
  }));
}

/** The most instruments a garden holds. Every one costs audio CPU, so this is deliberately modest. */
export const MAX_INSTRUMENTS = 8;

/** A new instrument of `type` for a list: a free id, and a name numbered if the type is already there. */
export function addableInstrument(list: readonly InstrumentConfig[], type: Layer): InstrumentConfig {
  const ids = new Set(list.map((i) => i.id));
  let n = 1;
  while (ids.has(n === 1 ? type : `${type}-${n}`)) n++;
  const id = n === 1 ? type : `${type}-${n}`;
  // Name by how many of the type exist now, then skip any name already taken
  const names = new Set(list.map((i) => i.name));
  let k = list.filter((i) => i.type === type).length + 1;
  let name = k === 1 ? LAYER_LABELS[type] : `${LAYER_LABELS[type]} ${k}`;
  while (names.has(name)) name = `${LAYER_LABELS[type]} ${++k}`;
  return newInstrument(type, id, name);
}

/**
 * Validates an untrusted instrument list. Entries that aren't instruments are dropped, repeated or
 * missing ids are replaced. A deliberately empty list stays empty (a garden may have no instruments),
 * but a list with nothing usable in it, or no list at all, falls back to the default garden.
 */
export function sanitizeInstruments(data: unknown): InstrumentConfig[] {
  if (!Array.isArray(data)) return DEFAULT_INSTRUMENTS;
  if (data.length === 0) return [];
  const out: InstrumentConfig[] = [];
  const used = new Set<string>();
  for (const item of data.slice(0, MAX_INSTRUMENTS)) {
    const o = obj(item);
    if (!LAYERS.includes(o.type as Layer)) continue;
    const type = o.type as Layer;
    let id = typeof o.id === "string" && o.id.length > 0 && o.id.length <= 40 ? o.id : type;
    for (let n = 2; used.has(id); n++) id = `${type}-${n}`;
    used.add(id);
    const name = typeof o.name === "string" ? o.name.trim().slice(0, MAX_NAME_LENGTH) : "";
    out.push({
      id,
      type,
      name: name || LAYER_LABELS[type],
      mix: sanitizeChannelMix(o.mix, DEFAULT_MIX[type]),
      structure: num(o.structure, -1, 1, 0),
      timing: num(o.timing, -1, 1, 0),
      octave: Math.round(num(o.octave, OCTAVE_RANGE[0], OCTAVE_RANGE[1], 0)),
      ...(type === "melody" ? { voice: sanitizeMelodyVoice(o.voice) } : {}),
      ...(type === "noise" ? { noise: sanitizeNoiseVoice(o.noise) } : {}),
      ...(type === "texture" ? { texture: sanitizeTextureVoice(o.texture) } : {}),
      ...(type === "pad" ? { pad: sanitizePadVoice(o.pad) } : {}),
      ...(type === "arpeggiator" ? { arp: sanitizeArpVoice(o.arp) } : {}),
      ...(type === "sampler" ? { sampler: sanitizeSamplerVoice(o.sampler) } : {}),
    });
  }
  return out.length ? out : DEFAULT_INSTRUMENTS;
}

/**
 * The shared reverb, for the whole garden (each instrument's reverb send is separate).
 * All 0..1; the defaults reproduce the sound before these were adjustable.
 */
export interface ReverbSettings {
  size: number; // tail length, 1 s .. 12 s
  level: number; // return level, 0.25x .. 4x (0.5 = unchanged)
  damping: number; // 0 = bright tail .. 1 = dark, muffled tail
}

export const DEFAULT_REVERB: ReverbSettings = { size: 0.6, level: 0.5, damping: 0 };

export const reverbDecaySeconds = (size: number) => Math.pow(12, size);
export const reverbGain = (level: number) => Math.pow(4, 2 * level - 1);
export const reverbDampingHz = (damping: number) => 18000 * Math.pow(500 / 18000, damping);

export function sanitizeReverb(data: unknown): ReverbSettings {
  const o = obj(data);
  const d = DEFAULT_REVERB;
  return { size: num(o.size, 0, 1, d.size), level: num(o.level, 0, 1, d.level), damping: num(o.damping, 0, 1, d.damping) };
}
