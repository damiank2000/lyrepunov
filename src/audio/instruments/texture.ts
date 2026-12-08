import * as Tone from "tone";
import { degreeToMidi } from "../scales";
import { InstrumentBase } from "./base";
import type { ApplyContext, TickContext } from "./types";
import { clamp01, lerp, midiToFreq } from "./util";

/** A drone and a grain cloud that brighten and thicken with chaos. */
export class TextureInstrument extends InstrumentBase {
  readonly type = "texture" as const;
  private droneGain = new Tone.Gain(0.25).connect(this.channel.input);
  private droneFilter = new Tone.Filter({ type: "lowpass", frequency: 400, Q: 1 }).connect(this.droneGain);
  private drone = new Tone.FatOscillator({ type: "sawtooth", count: 3, spread: 20 }).connect(this.droneFilter);
  private droneFifth = new Tone.FatOscillator({ type: "sawtooth", count: 3, spread: 20, volume: -6 }).connect(this.droneFilter);
  private windGain = new Tone.Gain(0).connect(this.channel.input);
  private windFilter = new Tone.Filter({ type: "bandpass", frequency: 800, Q: 4 }).connect(this.windGain);
  private wind = new Tone.Noise("pink").connect(this.windFilter);
  private grains = new Tone.PolySynth(Tone.Synth, {
    oscillator: { type: "sine" },
    envelope: { attack: 0.003, decay: 0.09, sustain: 0, release: 0.12 },
    volume: -4,
  }).connect(this.channel.input);

  constructor(...args: ConstructorParameters<typeof InstrumentBase>) {
    super(...args);
    this.grains.maxPolyphony = 16;
  }

  // Free-form: washy and present. Melodic: a quiet bed.
  protected baseDb(structure: number) {
    return lerp(-6, -16, structure);
  }

  protected applyVoice(a: ApplyContext) {
    if (!a.rootChanged) return;
    const droneRoot = midiToFreq(36 + a.root);
    this.drone.frequency.rampTo(droneRoot, 1);
    this.droneFifth.frequency.rampTo(droneRoot * 1.5, 1);
  }

  start() {
    this.drone.start();
    this.droneFifth.start();
    this.wind.start();
  }

  protected disposeVoice() {
    for (const node of [this.drone, this.droneFifth, this.droneFilter, this.droneGain, this.wind, this.windFilter, this.windGain, this.grains]) node.dispose();
  }

  stop() {
    this.drone.stop();
    this.droneFifth.stop();
    this.wind.stop();
    this.grains.releaseAll();
  }

  tick({ time, step, sixteenth, structure: s, chaos, root, scale, lambda, chaosAmount, x }: TickContext) {
    const brightness = clamp01((lambda + 0.6) / 1.2);
    this.droneFilter.frequency.rampTo(lerp(180, 2200, brightness) * (0.8 + x * 0.4), sixteenth * 2, time);
    this.drone.spread = lerp(10, 60, chaosAmount);
    this.windGain.gain.rampTo(chaosAmount * lerp(0.25, 0.08, s), sixteenth * 4, time);
    this.windFilter.frequency.rampTo(300 + x * 3000, sixteenth, time);
    if (Math.random() < chaosAmount * 0.5 + chaos * 0.1) {
      const note = degreeToMidi(Math.floor(Math.random() * scale.length * 2), scale, root, 6);
      const offset = Math.random() * sixteenth;
      const velocity = 0.2 + Math.random() * 0.3;
      this.grains.triggerAttackRelease(midiToFreq(note), 0.05, time + offset, velocity);
      this.host.flash(this.id, time + offset);
      this.host.emit(this.id, "grains", note, time + offset, 0.05, velocity);
    }
    // The drone sounds continuously; for MIDI it becomes a held root and fifth each bar
    if (step % 16 === 0) {
      this.host.emit(this.id, "drone", 36 + root, time, sixteenth * 16, 0.5);
      this.host.emit(this.id, "drone", 43 + root, time, sixteenth * 16, 0.4);
    }
  }
}
