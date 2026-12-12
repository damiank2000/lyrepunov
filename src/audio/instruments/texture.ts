import * as Tone from "tone";
import { DEFAULT_TEXTURE_VOICE, textureLevels } from "../mix";
import { degreeToMidi } from "../scales";
import { InstrumentBase } from "./base";
import type { ApplyContext, TickContext } from "./types";
import type { Point, Sequence } from "../../engine/lyapunov";
import { aim, clamp01, foldToCeiling, lerp, midiToFreq, startOrbit } from "./util";

/** A drone and a grain cloud that brighten and thicken with chaos. */
export class TextureInstrument extends InstrumentBase {
  readonly type = "texture" as const;
  // The balance control scales the drone (with its wind) and the grains separately, after their own levels
  private droneTrim = new Tone.Gain(1).connect(this.channel.input);
  private grainTrim = new Tone.Gain(1).connect(this.channel.input);
  private droneGain = new Tone.Gain(0.25).connect(this.droneTrim);
  private droneFilter = new Tone.Filter({ type: "lowpass", frequency: 400, Q: 1 }).connect(this.droneGain);
  private drone = new Tone.FatOscillator({ type: "sawtooth", count: 3, spread: 20 }).connect(this.droneFilter);
  private droneFifth = new Tone.FatOscillator({ type: "sawtooth", count: 3, spread: 20, volume: -6 }).connect(this.droneFilter);
  private windGain = new Tone.Gain(0).connect(this.droneTrim);
  private windFilter = new Tone.Filter({ type: "bandpass", frequency: 800, Q: 4 }).connect(this.windGain);
  private wind = new Tone.Noise("pink").connect(this.windFilter);
  private grains = new Tone.PolySynth(Tone.Synth, {
    oscillator: { type: "sine" },
    envelope: { attack: 0.003, decay: 0.09, sustain: 0, release: 0.12 },
    volume: -4,
  }).connect(this.grainTrim);

  private get levels() {
    return textureLevels((this.config.texture ?? DEFAULT_TEXTURE_VOICE).balance);
  }

  // Free-form: washy and present. Melodic: a quiet bed.
  protected baseDb(structure: number) {
    return lerp(-6, -16, structure);
  }

  // Like the percussion: the original follows the shared rhythm orbit, others have their own
  private orbit = this.config.id === "texture" ? null : startOrbit(this.config.id, "texture");
  private playing = false;
  private sounding = false;
  private stopTimer: ReturnType<typeof setTimeout> | undefined;

  /** The drone and wind run only while the garden plays and the texture can be heard. */
  private syncSound() {
    const want = this.playing && !this.silent;
    if (want) {
      clearTimeout(this.stopTimer);
      this.stopTimer = undefined;
      if (!this.sounding) {
        this.drone.start();
        this.droneFifth.start();
        this.wind.start();
        this.sounding = true;
      }
    } else if (this.sounding && this.stopTimer === undefined) {
      // After the strip's 50 ms fade-out, so stopping the oscillators can't click
      this.stopTimer = setTimeout(() => {
        this.stopTimer = undefined;
        this.stopSound();
      }, 80);
    }
  }

  private stopSound() {
    if (!this.sounding) return;
    this.drone.stop();
    this.droneFifth.stop();
    this.wind.stop();
    this.sounding = false;
  }

  setListener(p: Point, seq: Sequence) {
    if (this.orbit) aim(this.orbit, p, seq);
  }

  protected applyVoice(a: ApplyContext) {
    this.syncSound();
    this.grains.maxPolyphony = a.light ? 8 : 16;
    const { drone, grains } = this.levels;
    this.droneTrim.gain.rampTo(drone, 0.1);
    this.grainTrim.gain.rampTo(grains, 0.1);
    if (!a.rootChanged) return;
    const droneRoot = midiToFreq(36 + a.root);
    this.drone.frequency.rampTo(droneRoot, 1);
    this.droneFifth.frequency.rampTo(droneRoot * 1.5, 1);
  }

  start() {
    this.playing = true;
    this.syncSound();
  }

  protected disposeVoice() {
    clearTimeout(this.stopTimer);
    this.stopSound();
    for (const node of [this.drone, this.droneFifth, this.droneFilter, this.droneGain, this.wind, this.windFilter, this.windGain, this.grains, this.droneTrim, this.grainTrim]) node.dispose();
  }

  stop() {
    this.playing = false;
    clearTimeout(this.stopTimer);
    this.stopTimer = undefined;
    this.stopSound();
    this.grains.releaseAll();
  }

  protected play({ time, step, sixteenth, structure: s, chaos, root, scale, lambda, chaosAmount, x: sharedX }: TickContext) {
    if (this.silent) return;
    const x = this.orbit ? this.orbit.step() : sharedX;
    const brightness = clamp01((lambda + 0.6) / 1.2);
    this.droneFilter.frequency.rampTo(lerp(180, 2200, brightness) * (0.8 + x * 0.4), sixteenth * 2, time);
    this.drone.spread = lerp(10, 60, chaosAmount);
    this.windGain.gain.rampTo(chaosAmount * lerp(0.25, 0.08, s), sixteenth * 4, time);
    this.windFilter.frequency.rampTo(300 + x * 3000, sixteenth, time);
    const { drone: droneLevel, grains: grainLevel } = this.levels;
    if (grainLevel > 0 && Math.random() < chaosAmount * 0.5 + chaos * 0.1) {
      const note = foldToCeiling(degreeToMidi(Math.floor(Math.random() * scale.length * 2), scale, root, 6 + this.config.octave));
      const offset = Math.random() * sixteenth;
      const velocity = 0.2 + Math.random() * 0.3;
      this.grains.triggerAttackRelease(midiToFreq(note), 0.05, time + offset, velocity);
      this.host.flash(this.id, time + offset);
      this.host.emit(this.id, "grains", note, time + offset, 0.05, velocity);
    }
    // The drone sounds continuously; for MIDI it becomes a held root and fifth each bar
    if (droneLevel > 0 && step % 16 === 0) {
      this.host.emit(this.id, "drone", 36 + root, time, sixteenth * 16, 0.5);
      this.host.emit(this.id, "drone", 43 + root, time, sixteenth * 16, 0.4);
    }
  }
}
