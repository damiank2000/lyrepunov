import * as Tone from "tone";
import { InstrumentBase } from "./base";
import type { ApplyContext, TickContext } from "./types";
import type { Point, Sequence } from "../../engine/lyapunov";
import { aim, lerp, startOrbit } from "./util";

// General MIDI drum notes
const KICK = 36;
const SNARE = 38;
const CLOSED_HAT = 42;

/** Fires when the rhythm orbit crosses thresholds; Structure quantises the hits to a grid. */
export class PercussionInstrument extends InstrumentBase {
  readonly type = "percussion" as const;
  // The original percussion follows the garden's shared rhythm orbit; any other has its own, so
  // several percussion instruments play different patterns rather than the same hits
  private orbit = this.config.id === "percussion" ? null : startOrbit(this.config.id, "percussion");
  private prevX = 0.5;
  private pending = { kick: false, snare: false, hat: false };
  private kick = new Tone.MembraneSynth({ pitchDecay: 0.04, octaves: 6, envelope: { attack: 0.001, decay: 0.35, sustain: 0 } }).connect(
    this.channel.input,
  );
  private snare = new Tone.NoiseSynth({ noise: { type: "white" }, envelope: { attack: 0.001, decay: 0.14, sustain: 0 } }).connect(
    this.channel.input,
  );
  // A closed hat as a short burst of high-passed noise. It was a MetalSynth (six FM oscillator
  // pairs per hit), which alone took about as much audio CPU as everything else together. The
  // volume matches the old hat's level, measured.
  private hatFilter = new Tone.Filter({ type: "highpass", frequency: 7000, Q: 0.5 }).connect(this.channel.input);
  private hat = new Tone.NoiseSynth({
    noise: { type: "white" },
    envelope: { attack: 0.001, decay: 0.05, sustain: 0, release: 0.01 },
    volume: -5,
  }).connect(this.hatFilter);

  // Free-form: soft. Melodic: forward.
  protected baseDb(structure: number) {
    return lerp(-22, -6, structure);
  }

  protected applyVoice(_a: ApplyContext) {}

  setListener(p: Point, seq: Sequence) {
    if (this.orbit) aim(this.orbit, p, seq);
  }

  start() {}

  stop() {}

  protected disposeVoice() {
    for (const node of [this.kick, this.snare, this.hat, this.hatFilter]) node.dispose();
  }

  protected play({ time, step, sixteenth, structure: s, x: sharedX }: TickContext) {
    if (this.silent) {
      // Keep the rhythm's place, drop what was waiting, so unmuting doesn't fire a stale burst
      if (!this.orbit) this.prevX = sharedX;
      this.pending = { kick: false, snare: false, hat: false };
      return;
    }
    const x = this.orbit ? this.orbit.step() : sharedX;
    if (this.prevX < 0.5 && x >= 0.5) this.pending.kick = true;
    if (Math.abs(x - this.prevX) > 0.6) this.pending.snare = true;
    if (this.prevX < 0.8 && x >= 0.8) this.pending.hat = true;
    this.prevX = x;
    if (s > 0.8 && step % 16 === 0) this.pending.kick = true; // anchor the downbeat

    // Quantised: hits wait for their grid slot. Free-form: they fire now, loosely.
    const quantised = s > 0.5;
    const jitter = quantised ? 0 : Math.random() * 0.5 * sixteenth * (1 - s);
    let hit = false;
    if (this.pending.kick && (!quantised || step % 4 === 0)) {
      this.kick.triggerAttackRelease("C1", "8n", time + jitter, 0.9);
      this.host.emit(this.id, "drums", KICK, time + jitter, sixteenth, 0.9);
      this.pending.kick = false;
      hit = true;
    }
    if (this.pending.snare && (!quantised || step % 8 === 4)) {
      this.snare.triggerAttackRelease("16n", time + jitter, 0.5);
      this.host.emit(this.id, "drums", SNARE, time + jitter, sixteenth, 0.5);
      this.pending.snare = false;
      hit = true;
    }
    if (this.pending.hat) {
      const velocity = 0.3 + Math.random() * 0.3;
      this.hat.triggerAttackRelease("32n", time + jitter, velocity);
      this.host.emit(this.id, "drums", CLOSED_HAT, time + jitter, sixteenth / 2, velocity);
      this.pending.hat = false;
      hit = true;
    }
    if (hit) this.host.flash(this.id, time + jitter);
  }
}
