import type * as Tone from "tone";
import type { Point, Sequence } from "../../engine/lyapunov";
import type { Channel } from "../channel";
import type { InstrumentConfig, Layer } from "../mix";

/** MIDI parts; texture splits into the drone and the grain cloud. */
export type Part = "bass" | "melody" | "drums" | "drone" | "grains" | "pad" | "arp";

/** What an instrument needs from the garden it plays in. */
export interface Host {
  /** Lights the instrument's activity indicator at an audio-context time. */
  flash(id: string, time: number): void;
  /** Reports a note as played, for MIDI capture (dropped if the instrument is muted). */
  emit(id: string, part: Part, pitch: number, time: number, duration: number, velocity: number): void;
}

/** The shared buses every instrument's mixer strip feeds. */
export interface Bus {
  master: Tone.InputNode;
  reverb: Tone.InputNode;
  delay: Tone.InputNode;
}

/** Musical state shared by everything playing at once. */
export interface Harmony {
  /** The scale degree the bass is on; melodies steer toward its chord. */
  chordRoot: number;
}

/** Everything one sixteenth-note step of the garden hands each instrument. */
export interface TickContext {
  time: number;
  step: number;
  sixteenth: number;
  structure: number;
  chaos: number;
  root: number;
  scale: readonly number[];
  lambda: number;
  /** 0 when stable, 1 when strongly chaotic. */
  chaosAmount: number;
  /** The shared rhythm orbit's value for this step. */
  x: number;
  /** The attractor's cycle at the listener, as values in 0..1 (empty when chaotic). */
  cycle: readonly number[];
  harmony: Harmony;
}

/** What changed since the last time settings were applied to the audio graph. */
export interface ApplyContext {
  structure: number;
  tempo: number;
  root: number;
  structureChanged: boolean;
  tempoChanged: boolean;
  rootChanged: boolean;
  /** Light quality: fewer voices, for slower devices. */
  light: boolean;
  /** A new instrument's first apply: set levels at once rather than ramping to them. */
  jump?: boolean;
}

/** One playing instrument: its synths, its mixer strip and the rules for what it plays. */
export interface Instrument {
  readonly id: string;
  readonly type: Layer;
  readonly channel: Channel;
  /** The latest settings. Assigned as soon as they change; the audio graph follows at the next apply. */
  config: InstrumentConfig;
  muted: boolean;
  start(): void;
  stop(): void;
  setListener(p: Point, seq: Sequence): void;
  /** Brings the audio graph in line with config, touching only what has changed. */
  apply(a: ApplyContext): void;
  tick(t: TickContext): void;
  /** Releases every audio node. Call only once the instrument has been silenced and stopped. */
  dispose(): void;
}
