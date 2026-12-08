import * as Tone from "tone";
import { degreeToMidi } from "../scales";
import { InstrumentBase } from "./base";
import type { ApplyContext, TickContext } from "./types";
import { foldToCeiling, lerp, midiToFreq, startOffset } from "./util";

/** Loops the attractor's cycle; in chaotic regions it holds the root. */
export class BassInstrument extends InstrumentBase {
  readonly type = "bass" as const;
  // A second bass starts partway round the cycle
  private count = Math.floor(startOffset(this.config.id, "bass") * 8);
  private synth = new Tone.MonoSynth({
    oscillator: { type: "sawtooth" },
    filter: { Q: 2, type: "lowpass", rolloff: -24 },
    envelope: { attack: 0.01, decay: 0.3, sustain: 0.5, release: 0.4 },
    filterEnvelope: { attack: 0.005, decay: 0.25, sustain: 0.2, release: 0.5, baseFrequency: 70, octaves: 2.5 },
  }).connect(this.channel.input);

  protected baseDb() {
    return -6;
  }

  protected applyVoice(a: ApplyContext) {
    if (a.structureChanged) this.synth.set({ envelope: { attack: lerp(0.3, 0.01, a.structure), release: lerp(2, 0.2, a.structure) } });
  }

  start() {}

  stop() {
    this.synth.triggerRelease();
  }

  protected disposeVoice() {
    this.synth.dispose();
  }

  protected play({ time, step, sixteenth, structure: s, root, scale, cycle, harmony }: TickContext) {
    const every = s > 0.66 ? 4 : s > 0.33 ? 8 : 16;
    if (step % every !== 0) return;
    const degree = cycle.length ? Math.floor(cycle[this.count % cycle.length] * scale.length) : 0;
    this.count++;
    harmony.chordRoot = degree; // melodies follow it even while the bass is silent
    if (this.silent) return;
    const note = foldToCeiling(degreeToMidi(degree, scale, root, 1 + this.config.octave));
    const length = sixteenth * every * lerp(0.95, 0.6, s);
    const velocity = lerp(0.6, 0.9, s);
    this.synth.triggerAttackRelease(midiToFreq(note), length, time, velocity);
    this.host.flash(this.id, time);
    this.host.emit(this.id, "bass", note, time, length, velocity);
  }
}
