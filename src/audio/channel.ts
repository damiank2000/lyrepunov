import * as Tone from "tone";
import { cutoffToFrequency, LFO_MAX_CENTS, lfoFrequency, resonanceToQ, VOLUME_OFF, type ChannelMix, type Character } from "./mix";

type CharacterEffect = Tone.Chorus | Tone.Phaser | Tone.Distortion | Tone.BitCrusher | Tone.AutoFilter;

function createEffect(character: Character): CharacterEffect | null {
  switch (character) {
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
    case "None":
      return null;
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
 *   input → character effect → filter → pan → fader → mute ─┬→ master
 *                                  ↑                        ├→ reverb send
 *                     tempo-synced sweep (detune)           └→ delay send
 * Sends are post-fader, so muting or pulling the fader down also silences them.
 * The sweep moves the filter's detune in cents, so it sweeps evenly in pitch.
 */
export class Channel {
  readonly input = new Tone.Gain();
  private effect: CharacterEffect | null = null;
  private character: Character = "None";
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
    if (mix.character !== this.character) this.setCharacter(mix.character);
    if (this.effect) applyAmount(this.effect, mix.amount);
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
    for (const node of [this.input, this.effect, this.filter, this.sweep, this.panner, this.fader, this.muteGain, this.reverbSend, this.delaySend]) node?.dispose();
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

  private setCharacter(character: Character) {
    this.input.disconnect();
    this.effect?.dispose();
    this.effect = createEffect(character);
    this.character = character;
    if (this.effect) this.input.chain(this.effect, this.filter);
    else this.input.connect(this.filter);
  }
}
