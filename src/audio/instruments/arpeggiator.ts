import * as Tone from "tone";
import type { Point, Sequence } from "../../engine/lyapunov";
import { arpIndex, arpPool } from "../arpeggio";
import { ARP_STEPS, DEFAULT_ARP_VOICE, type ArpPattern } from "../mix";
import { InstrumentBase } from "./base";
import type { ApplyContext, TickContext } from "./types";
import { aim, lerp, midiToFreq, startOrbit } from "./util";

const POLYPHONY = 10;
const LIGHT_POLYPHONY = 6;

/**
 * Plays the bass's current chord one note at a time, in a pattern. With its pattern and rate on Auto, its own running
 * orbit chooses each bar's direction and speed, and it also opens and closes the tone. Chaos adds colour tones to the
 * chord and a few gaps; Structure makes it firmer and brighter.
 */
export class ArpeggiatorInstrument extends InstrumentBase {
  readonly type = "arpeggiator" as const;
  private orbit = startOrbit(this.config.id, "arpeggiator");
  private count = 0;
  // What Auto has chosen for this bar
  private autoEvery = 2;
  private autoPattern: Exclude<ArpPattern, "Auto"> = "Up";
  private filter = new Tone.Filter({ type: "lowpass", frequency: 3000, Q: 0.7, rolloff: -12 }).connect(this.channel.input);
  private synth = new Tone.PolySynth(Tone.Synth, {
    oscillator: { type: "triangle" },
    envelope: { attack: 0.004, decay: 0.2, sustain: 0, release: 0.15 },
  }).connect(this.filter);

  private get voice() {
    return this.config.arp ?? DEFAULT_ARP_VOICE;
  }

  // Above the pad and under the melody
  protected baseDb(structure: number) {
    return lerp(-15, -12, structure);
  }

  setListener(p: Point, seq: Sequence) {
    aim(this.orbit, p, seq);
  }

  protected applyVoice({ light, structure: s, structureChanged }: ApplyContext) {
    this.synth.maxPolyphony = light ? LIGHT_POLYPHONY : POLYPHONY;
    // Free-form is soft and sine-like; Melodic is plucked and brighter
    if (structureChanged) this.synth.set({ oscillator: { type: s < 0.4 ? "sine" : "triangle" }, envelope: { decay: lerp(0.35, 0.15, s) } });
  }

  start() {}

  stop() {
    this.synth.releaseAll();
  }

  protected disposeVoice() {
    this.synth.dispose();
    this.filter.dispose();
  }

  protected play({ time, step, sixteenth, structure: s, chaos, chaosAmount, root, scale, harmony }: TickContext) {
    // Stepped even while silent, so it keeps its place
    const x = this.orbit.step();
    const { pattern, rate, span } = this.voice;
    if (step % 16 === 0) {
      // Each bar the orbit picks a direction and a speed (used only by what is on Auto)
      this.autoPattern = x < 0.25 ? "Down" : x < 0.5 ? "Up" : x < 0.75 ? "Up & down" : "Random";
      this.autoEvery = x < 0.15 ? 4 : x < 0.6 ? 2 : 1;
    }
    if (this.silent) return;
    const every = rate === "Auto" ? this.autoEvery : ARP_STEPS[rate];
    if (step % every !== 0) return;
    if (step % 4 === 0) this.filter.frequency.rampTo(lerp(1200, 6000, x) * lerp(0.8, 1.4, s), sixteenth * 4, time);
    // A few gaps, more when chaotic and fewer when firm
    if (Math.random() < (0.05 + chaosAmount * 0.2) * (1 - s * 0.5) + chaos * 0.05) {
      this.count++;
      return;
    }
    const pool = arpPool(harmony.chordRoot, chaosAmount, scale, root, this.config.octave, span);
    const note = pool[arpIndex(pattern === "Auto" ? this.autoPattern : pattern, this.count++, pool.length, Math.random())];
    const accent = step % 4 === 0 ? 1 : 0.75;
    const velocity = accent * lerp(0.4, 0.65, s);
    const length = sixteenth * every * 0.8;
    this.synth.triggerAttackRelease(midiToFreq(note), length, time, velocity);
    this.host.flash(this.id, time);
    this.host.emit(this.id, "arp", note, time, length, velocity);
  }
}
