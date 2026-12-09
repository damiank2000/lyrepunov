import * as Tone from "tone";
import type { Point, Sequence } from "../../engine/lyapunov";
import { DEFAULT_PAD_VOICE, type PadChord } from "../mix";
import { padNotes } from "../chords";
import { InstrumentBase } from "./base";
import type { ApplyContext, TickContext } from "./types";
import { aim, lerp, midiToFreq, startOrbit } from "./util";

const POLYPHONY = 12;
const LIGHT_POLYPHONY = 8;
const LIGHT_TRIM_DB = -5;

/**
 * A slow chord that follows the bass: sustained, soft-edged notes built on the bass's current root
 * (see Harmony), voiced close together. Chaos adds colour tones (sevenths, then ninths). When the
 * chord changes, tones it shares with the last one keep sounding and only the others fade in and
 * out, so it glides rather than jumps.
 */
export class PadInstrument extends InstrumentBase {
  readonly type = "pad" as const;
  private orbit = startOrbit(this.config.id, "pad");
  private appliedLight: boolean | undefined;
  /** The notes sounding now, with when each began (audio-context seconds), for MIDI capture. */
  private held = new Map<number, { start: number; velocity: number }>();
  private sinceChange = Infinity;
  private filter = new Tone.Filter({ type: "lowpass", frequency: 1500, Q: 0.5, rolloff: -12 }).connect(this.channel.input);
  private synth = new Tone.PolySynth(Tone.Synth, {
    oscillator: { type: "fatsawtooth", count: 2, spread: 14 },
    envelope: { attack: 1.5, decay: 0.5, sustain: 0.85, release: 3 },
  }).connect(this.filter);

  private get chord(): PadChord {
    return this.config.pad?.chord ?? DEFAULT_PAD_VOICE.chord;
  }

  // Quiet and wide: a bed under the other instruments, softer as Structure rises (the melody takes over)
  protected baseDb(structure: number) {
    return lerp(-12, -17, structure);
  }

  setListener(p: Point, seq: Sequence) {
    aim(this.orbit, p, seq);
  }

  protected applyVoice({ structure: s, structureChanged, light }: ApplyContext) {
    if (light !== this.appliedLight) {
      this.appliedLight = light;
      this.synth.maxPolyphony = light ? LIGHT_POLYPHONY : POLYPHONY;
      // One oscillator per voice instead of two slightly detuned ones
      this.synth.set({ oscillator: light ? { type: "sawtooth" } : { type: "fatsawtooth", count: 2, spread: 14 } });
      // (and level-matched: the pair of detuned oscillators is quieter than one)
      this.synth.volume.value = light ? LIGHT_TRIM_DB : 0;
    }
    // Free-form swells in over a couple of seconds; Melodic comes in sooner
    if (structureChanged) this.synth.set({ envelope: { attack: lerp(2.5, 0.7, s), release: lerp(4, 1.8, s) } });
  }

  start() {
    this.sinceChange = Infinity;
  }

  stop() {
    this.releaseAll(Tone.now());
    this.synth.releaseAll();
  }

  protected disposeVoice() {
    this.synth.dispose();
    this.filter.dispose();
  }

  /** Lets go of every held note at `time`, reporting each as played (for MIDI) with how long it lasted. */
  private releaseAll(time: number) {
    for (const [note, { start, velocity }] of this.held) this.host.emit(this.id, "pad", note, start, Math.max(0.05, time - start), velocity);
    if (this.held.size) this.synth.triggerRelease([...this.held.keys()].map(midiToFreq), time);
    this.held.clear();
    this.sinceChange = Infinity;
  }

  protected play({ time, step, sixteenth, structure: s, chaosAmount, root, scale, harmony }: TickContext) {
    // Stepped even while silent, so it keeps its place
    const x = this.orbit.step();
    if (this.silent) {
      if (this.held.size) this.releaseAll(time);
      return;
    }
    // The tone slowly opens and closes with the orbit, and brightens with chaos
    if (step % 4 === 0) this.filter.frequency.rampTo(lerp(500, 2600, x) * lerp(0.8, 1.6, chaosAmount), sixteenth * 16, time);

    const notes = padNotes(harmony.chordRoot, this.chord, chaosAmount, scale, root, this.config.octave);
    this.sinceChange++;
    const same = notes.length === this.held.size && notes.every((n) => this.held.has(n));
    // A chord holds for at least a bar (half a bar when Melodic), however fast the bass moves
    const hold = s > 0.66 ? 8 : 16;
    if (same || (this.held.size > 0 && this.sinceChange < hold)) return;

    const velocity = lerp(0.45, 0.7, s);
    const leaving = [...this.held.keys()].filter((n) => !notes.includes(n));
    for (const n of leaving) {
      const { start, velocity: v } = this.held.get(n)!;
      this.host.emit(this.id, "pad", n, start, Math.max(0.05, time - start), v);
      this.held.delete(n);
    }
    if (leaving.length) this.synth.triggerRelease(leaving.map(midiToFreq), time);
    const arriving = notes.filter((n) => !this.held.has(n));
    if (arriving.length) this.synth.triggerAttack(arriving.map(midiToFreq), time, velocity);
    for (const n of arriving) this.held.set(n, { start: time, velocity });
    this.sinceChange = 0;
    this.host.flash(this.id, time);
  }
}
