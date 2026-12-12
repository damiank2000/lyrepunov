import * as Tone from "tone";
import { cutoffToFrequency, LFO_MAX_CENTS, lfoFrequency, resonanceToQ, VOLUME_OFF, type ChannelMix, type EffectSlot, type EffectType } from "./mix";

type CharacterEffect = Tone.Chorus | Tone.Phaser | Tone.Distortion | Tone.BitCrusher | Tone.AutoFilter;

function createEffect(type: EffectType): CharacterEffect {
  switch (type) {
    case "Chorus":
      return new Tone.Chorus({ frequency: 1.5, delayTime: 3.5, depth: 0.7, spread: 180 }).start();
    case "Phaser":
      return new Tone.Phaser({ frequency: 0.4, octaves: 3, baseFrequency: 400 });
    case "Distortion":
      return new Tone.Distortion({ distortion: 0.5, oversample: "2x" });
    case "Bitcrusher":
      return new Tone.BitCrusher(6);
    case "Auto-filter":
      return new Tone.AutoFilter({ frequency: 0.3, baseFrequency: 200, octaves: 4 }).start();
  }
}

/** Sets how strongly the effect is applied. Amount 0 is fully dry. */
function applyAmount(effect: CharacterEffect, amount: number) {
  effect.wet.rampTo(amount, 0.1);
  if (effect instanceof Tone.Distortion) effect.distortion = 0.15 + amount * 0.85;
  if (effect instanceof Tone.BitCrusher) effect.bits.value = Math.round(8 - amount * 5); // 8 bits down to 3
}

/**
 * One mixer strip:
 *   input → effect 1 → … → effect N → filter → pan → fader → mute ─┬→ master
 *           (0 to MAX_EFFECTS)             ↑                       ├→ reverb send
 *                             tempo-synced sweep (detune)          └→ delay send
 * Sends are post-fader, so muting or pulling the fader down also silences them.
 * The sweep moves the filter's detune in cents, so it sweeps evenly in pitch.
 */
export class Channel {
  readonly input = new Tone.Gain();
  private effects: { type: EffectType; node: CharacterEffect }[] = [];
  private filter = new Tone.Filter({ type: "lowpass", frequency: 20000, Q: 0.7 });
  private sweep = new Tone.LFO({ frequency: 1, min: 0, max: 0 });
  private panner = new Tone.Panner(0);
  private fader = new Tone.Volume(0);
  private muteGain = new Tone.Gain(1);
  private reverbSend = new Tone.Gain(0);
  private delaySend = new Tone.Gain(0);

  constructor(master: Tone.InputNode, reverb: Tone.InputNode, delay: Tone.InputNode) {
    this.input.connect(this.filter);
    this.sweep.connect(this.filter.detune);
    this.filter.chain(this.panner, this.fader, this.muteGain);
    this.muteGain.connect(master);
    this.muteGain.connect(this.reverbSend);
    this.muteGain.connect(this.delaySend);
    this.reverbSend.connect(reverb);
    this.delaySend.connect(delay);
  }

  /**
   * baseDb is the level Structure sets for this layer; the mix volume is relative to it.
   * At VOLUME_OFF the channel is silenced outright, sends included.
   */
  apply(mix: ChannelMix, baseDb: number, muted: boolean, bpm: number, jump = false) {
    this.applyEffects(mix.effects);
    this.applyFilter(mix, bpm);
    this.panner.pan.rampTo(mix.pan, 0.1);
    // A strip added while playing starts at its level; ramping up from 0 dB would blare for 0.3 s
    if (jump) this.fader.volume.value = baseDb + mix.volume;
    else this.fader.volume.rampTo(baseDb + mix.volume, 0.3);
    this.muteGain.gain.rampTo(muted || mix.volume <= VOLUME_OFF ? 0 : 1, 0.05);
    this.reverbSend.gain.rampTo(mix.reverb, 0.1);
    this.delaySend.gain.rampTo(mix.delay, 0.1);
  }

  /** Fades the strip out, ahead of disposing it. */
  silence() {
    this.muteGain.gain.rampTo(0, 0.05);
  }

  dispose() {
    this.sweep.stop();
    for (const node of [this.input, ...this.effects.map((e) => e.node), this.filter, this.sweep, this.panner, this.fader, this.muteGain, this.reverbSend, this.delaySend]) node?.dispose();
  }

  private applyFilter(mix: ChannelMix, bpm: number) {
    const filter = this.filter;
    if (filter.type !== mix.filterType) filter.type = mix.filterType;
    if (filter.rolloff !== -mix.slope) filter.rolloff = mix.slope === 24 ? -24 : -12;
    filter.frequency.rampTo(cutoffToFrequency(mix.cutoff), 0.1);
    filter.Q.rampTo(resonanceToQ(mix.resonance, mix.slope), 0.1);

    const rate = lfoFrequency(mix.lfoRate, bpm);
    if (rate > 0 && mix.lfoDepth > 0) {
      this.sweep.frequency.rampTo(rate, 0.1);
      this.sweep.min = -mix.lfoDepth * LFO_MAX_CENTS;
      this.sweep.max = mix.lfoDepth * LFO_MAX_CENTS;
      if (this.sweep.state !== "started") this.sweep.start();
    } else if (this.sweep.state === "started") {
      this.sweep.stop(); // a stopped LFO rests midway between min and max: no detune
      this.sweep.min = this.sweep.max = 0;
    }
  }

  /** Brings the chain in line with the mix: rewires only if the list of effect types changed, then sets amounts. */
  private applyEffects(slots: readonly EffectSlot[]) {
    const unchanged = slots.length === this.effects.length && slots.every((s, i) => s.type === this.effects[i].type);
    if (!unchanged) this.rewire(slots);
    slots.forEach((s, i) => applyAmount(this.effects[i].node, s.amount));
  }

  /** Rebuilds the chain, keeping any effect that is still the same type in the same position. */
  private rewire(slots: readonly EffectSlot[]) {
    const old = this.effects;
    const next = slots.map((s, i) => (old[i]?.type === s.type ? old[i] : { type: s.type, node: createEffect(s.type) }));
    this.input.disconnect();
    for (const e of old) e.node.disconnect();
    for (const e of old) if (!next.includes(e)) e.node.dispose();
    this.effects = next;
    this.input.chain(...next.map((e) => e.node), this.filter);
  }
}
