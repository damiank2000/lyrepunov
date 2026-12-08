import * as Tone from "tone";
import type { Point, Sequence } from "../../engine/lyapunov";
import { DEFAULT_NOISE_VOICE, type NoiseColor } from "../mix";
import { InstrumentBase } from "./base";
import type { ApplyContext, TickContext } from "./types";
import { aim, lerp, startOrbit } from "./util";

// Each colour's resting brightness (the orbit sweeps around it) and a level trim that makes the three
// about as loud as each other at the same fader position, measured by rendering each and comparing RMS.
// Brown is mostly low frequencies and needs the most level; white is bright, so it sits lower and
// opens up higher.
const COLORS: Record<NoiseColor, { cutoff: number; trimDb: number }> = {
  Brown: { cutoff: 900, trimDb: 13 },
  Pink: { cutoff: 1800, trimDb: 14.5 },
  White: { cutoff: 5000, trimDb: 9.5 },
};

/**
 * A bed of noise whose brightness and level drift with its own running orbit. Movement 0 is a steady
 * wash; more makes it sweep and swell like wind or surf. Structure slows the drift down: in
 * Free-form the sweeps are long, in Melodic they are quicker and shallower, closer to a pulse.
 */
export class NoiseInstrument extends InstrumentBase {
  readonly type = "noise" as const;
  private orbit = startOrbit(this.config.id, "noise");
  private playing = false;
  private sounding = false;
  private color: NoiseColor | undefined;
  private stopTimer: ReturnType<typeof setTimeout> | undefined;
  private gain = new Tone.Gain(0.3).connect(this.channel.input);
  private filter = new Tone.Filter({ type: "lowpass", frequency: 1200, Q: 0.7 }).connect(this.gain);
  private source: Tone.Noise | null = null;

  protected baseDb() {
    return -16;
  }

  setListener(p: Point, seq: Sequence) {
    aim(this.orbit, p, seq);
  }

  private get voice() {
    return this.config.noise ?? DEFAULT_NOISE_VOICE;
  }

  /** Creates (or swaps) the noise source for the chosen colour. */
  private ensureSource() {
    const { color } = this.voice;
    if (this.source && this.color === color) return;
    const wasSounding = this.sounding;
    this.source?.dispose();
    this.source = new Tone.Noise(color.toLowerCase() as "brown" | "pink" | "white").connect(this.filter);
    this.source.volume.value = COLORS[color].trimDb;
    this.color = color;
    if (wasSounding) this.source.start();
  }

  private syncSound() {
    const want = this.playing && !this.silent;
    if (want) {
      clearTimeout(this.stopTimer);
      this.stopTimer = undefined;
      if (!this.sounding) {
        this.ensureSource();
        this.source!.start();
        this.sounding = true;
      }
    } else if (this.sounding && this.stopTimer === undefined) {
      // After the strip's 50 ms fade-out, so stopping can't click
      this.stopTimer = setTimeout(() => {
        this.stopTimer = undefined;
        this.stopSound();
      }, 80);
    }
  }

  private stopSound() {
    if (!this.sounding) return;
    this.source?.stop();
    this.sounding = false;
  }

  protected applyVoice(_a: ApplyContext) {
    this.ensureSource();
    this.syncSound();
  }

  start() {
    this.playing = true;
    this.syncSound();
  }

  stop() {
    this.playing = false;
    clearTimeout(this.stopTimer);
    this.stopTimer = undefined;
    this.stopSound();
  }

  protected disposeVoice() {
    clearTimeout(this.stopTimer);
    this.stopSound();
    for (const node of [this.source, this.filter, this.gain]) node?.dispose();
  }

  protected play({ time, step, sixteenth, structure: s }: TickContext) {
    if (this.silent) return;
    const x = this.orbit.step();
    const { movement } = this.voice;
    // Brightness sweeps up to ±3 octaves around the colour's own centre and the level swells by up to 60%
    const cutoff = COLORS[this.voice.color].cutoff * Math.pow(2, (x - 0.5) * movement * 6);
    const level = 0.3 * (1 - movement * 0.6 + movement * 0.6 * x * 1.6);
    // Free-form drifts over a bar or so, Melodic follows each beat
    const glide = sixteenth * lerp(8, 1.5, s);
    this.filter.frequency.rampTo(cutoff, glide, time);
    this.gain.gain.rampTo(level, glide, time);
    // The light flickers on the beat, so a steady bed still shows that it is alive
    if (step % 4 === 0) this.host.flash(this.id, time);
  }
}
