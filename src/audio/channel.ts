import * as Tone from "tone";
import { cutoffToFrequency, DELAY_TIME_RANGE, LFO_MAX_OCTAVES, lfoFrequency, resonanceToQ, VOLUME_OFF, type ChannelMix, type EffectSlot, type EffectType } from "./mix";

type ChainEffect = Tone.Chorus | Tone.Phaser | Tone.Distortion | Tone.BitCrusher | Tone.Filter | Tone.AutoPanner | Tone.Gain | Tone.FeedbackDelay;

/** An effect in the chain. A filter sweep is a filter plus the LFO that moves its detune; a volume sweep is a gain plus the LFO that moves it. */
interface ChainEntry {
  type: EffectType;
  node: ChainEffect;
  lfo?: Tone.LFO;
  /** A volume sweep's depth control, between its LFO and the gain it moves. */
  depth?: Tone.Gain;
  /** Other nodes the entry made, to dispose with it. */
  extra?: Tone.ToneAudioNode[];
}

function createEffect(type: EffectType): ChainEntry {
  switch (type) {
    case "Filter sweep": {
      // Tone's own AutoFilter sweeps linearly in Hz. This moves the filter's detune in cents instead,
      // so the sweep is even in pitch, as the strip's own sweep was.
      const node = new Tone.Filter({ type: "lowpass", frequency: 20000, Q: 0.7 });
      const lfo = new Tone.LFO({ frequency: 1, min: 0, max: 0 });
      lfo.connect(node.detune);
      lfo.start();
      return { type, node, lfo };
    }
    case "Volume sweep": {
      // Not Tone's Tremolo, whose depth never reaches silence (at 100% its quiet half was still about half as loud).
      // Here the gain itself swings between 1 and 1 − depth, so 100% goes right down to nothing.
      // Tone's LFO never quite reaches the ends of its range (a square wave swings 0.076 to 0.924, not 0 to 1), so it is
      // stretched a little past 0..1 and clipped back, which makes both ends exact. The depth then scales it:
      // the gain is (1 − depth) plus depth × the 0..1 wave.
      const node = new Tone.Gain(0);
      const lfo = new Tone.LFO({ frequency: 1, min: -0.1, max: 1.1 });
      const clip = new Tone.WaveShaper((x) => Math.min(1, Math.max(0, x)), 4096);
      const depth = new Tone.Gain(0);
      lfo.chain(clip, depth, node.gain);
      lfo.start();
      return { type, node, lfo, depth, extra: [clip] };
    }
    default:
      return { type, node: createSimpleEffect(type) };
  }
}

function createSimpleEffect(type: EffectType): Exclude<ChainEffect, Tone.Filter> {
  switch (type) {
    case "Chorus":
      return new Tone.Chorus({ frequency: 1.5, delayTime: 3.5, depth: 0.7, spread: 180 }).start();
    case "Phaser":
      return new Tone.Phaser({ frequency: 0.4, octaves: 3, baseFrequency: 400 });
    case "Distortion":
      return new Tone.Distortion({ distortion: 0.5, oversample: "2x" });
    case "Bitcrusher":
      return new Tone.BitCrusher(6);
    case "Delay":
      return new Tone.FeedbackDelay({ delayTime: 0.3, feedback: 0.36, maxDelay: DELAY_TIME_RANGE[1] / 1000, wet: 0.35 });
    case "Auto-pan":
      return new Tone.AutoPanner({ frequency: 1, depth: 0.5 }).start();
    default:
      throw new Error(`No simple effect called ${type}`);
  }
}

/** Sets an effect to a slot's settings. The LFO effects take their rate from the tempo. */
function applySlot({ node: effect, lfo, depth }: ChainEntry, slot: EffectSlot, bpm: number) {
  if (effect instanceof Tone.Filter && lfo) {
    const slope = slot.slope ?? 12;
    if (effect.type !== (slot.filterType ?? "lowpass")) effect.type = slot.filterType ?? "lowpass";
    if (effect.rolloff !== -slope) effect.rolloff = slope === 24 ? -24 : -12;
    effect.frequency.rampTo(cutoffToFrequency(slot.cutoff ?? 0.5), 0.1);
    effect.Q.rampTo(resonanceToQ(slot.resonance ?? 0.3, slope), 0.1);
    // The sweep moves the cutoff from `depth × 3` octaves below the centre to as many above it
    const cents = slot.amount * LFO_MAX_OCTAVES * 1200;
    lfo.type = slot.wave ?? "sine";
    lfo.min = -cents;
    lfo.max = cents;
    lfo.frequency.rampTo(lfoFrequency(slot.rate ?? "1 bar", bpm), 0.1);
    return;
  }
  if (effect instanceof Tone.Gain && lfo && depth) {
    lfo.type = slot.wave ?? "sine";
    effect.gain.rampTo(1 - slot.amount, 0.1);
    depth.gain.rampTo(slot.amount, 0.1);
    lfo.frequency.rampTo(lfoFrequency(slot.rate ?? "⅛ note", bpm), 0.1);
    return;
  }
  if (effect instanceof Tone.AutoPanner) {
    effect.depth.rampTo(slot.amount, 0.1);
    effect.type = slot.wave ?? "sine";
    effect.frequency.rampTo(lfoFrequency(slot.rate ?? "½ note", bpm), 0.1);
    return;
  }
  if (effect instanceof Tone.Filter) return; // a filter sweep always has its LFO, handled above
  if (effect instanceof Tone.Gain) return; // likewise a volume sweep
  // The rest: amount is how wet the effect is, and 0 is fully dry
  effect.wet.rampTo(slot.amount, 0.1);
  if (effect instanceof Tone.FeedbackDelay) {
    // Repeat 0..1 is the feedback, held under 0.9 so the echoes always die away
    effect.feedback.rampTo((slot.repeat ?? 0.4) * 0.9, 0.1);
    effect.delayTime.rampTo((slot.time ?? 300) / 1000, 0.1);
  }
  if (effect instanceof Tone.Chorus) {
    effect.frequency.rampTo(slot.frequency ?? 1.5, 0.1);
    effect.depth = slot.depth ?? 0.7;
  }
  if (effect instanceof Tone.Phaser) {
    effect.frequency.rampTo(slot.frequency ?? 0.4, 0.1);
    effect.octaves = (slot.depth ?? 0.5) * 6; // 0.5 is the 3 octaves it always swept
  }
  if (effect instanceof Tone.Distortion) effect.distortion = 0.15 + slot.amount * 0.85;
  if (effect instanceof Tone.BitCrusher) effect.bits.value = Math.round(8 - slot.amount * 5); // 8 bits down to 3
}

function disposeEntry({ node, lfo, depth, extra }: ChainEntry) {
  lfo?.stop();
  lfo?.dispose();
  depth?.dispose();
  extra?.forEach((n) => n.dispose());
  node.dispose();
}

/**
 * One mixer strip:
 *   input → effect 1 → … → effect N → filter → pan → fader → mute ─┬→ master
 *           (0 to MAX_EFFECTS)                                      ├→ reverb send
 *                                                                   └→ delay send
 * Sends are post-fader, so muting or pulling the fader down also silences them.
 * The tempo-synced sweeps (filter sweep, auto-pan, volume sweep) are effects like the others.
 */
export class Channel {
  readonly input = new Tone.Gain();
  private effects: ChainEntry[] = [];
  private filter = new Tone.Filter({ type: "lowpass", frequency: 20000, Q: 0.7 });
  private panner = new Tone.Panner(0);
  private fader = new Tone.Volume(0);
  private muteGain = new Tone.Gain(1);
  private reverbSend = new Tone.Gain(0);
  private delaySend = new Tone.Gain(0);

  constructor(master: Tone.InputNode, reverb: Tone.InputNode, delay: Tone.InputNode) {
    this.input.connect(this.filter);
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
    this.applyEffects(mix.effects, bpm);
    this.applyFilter(mix);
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
    for (const e of this.effects) disposeEntry(e);
    for (const node of [this.input, this.filter, this.panner, this.fader, this.muteGain, this.reverbSend, this.delaySend]) node.dispose();
  }

  private applyFilter(mix: ChannelMix) {
    const filter = this.filter;
    if (filter.type !== mix.filterType) filter.type = mix.filterType;
    if (filter.rolloff !== -mix.slope) filter.rolloff = mix.slope === 24 ? -24 : -12;
    filter.frequency.rampTo(cutoffToFrequency(mix.cutoff), 0.1);
    filter.Q.rampTo(resonanceToQ(mix.resonance, mix.slope), 0.1);
  }

  /** Brings the chain in line with the mix: rewires only if the list of effect types changed, then applies each one's settings. */
  private applyEffects(slots: readonly EffectSlot[], bpm: number) {
    const unchanged = slots.length === this.effects.length && slots.every((s, i) => s.type === this.effects[i].type);
    if (!unchanged) this.rewire(slots);
    slots.forEach((s, i) => applySlot(this.effects[i], s, bpm));
  }

  /** Rebuilds the chain, keeping any effect that is still the same type in the same position. */
  private rewire(slots: readonly EffectSlot[]) {
    const old = this.effects;
    const next = slots.map((s, i) => (old[i]?.type === s.type ? old[i] : createEffect(s.type)));
    this.input.disconnect();
    for (const e of old) e.node.disconnect();
    for (const e of old) if (!next.includes(e)) disposeEntry(e);
    this.effects = next;
    this.input.chain(...next.map((e) => e.node), this.filter);
    // The strip's pan control sums its input to mono (Tone's default), which would cancel an auto-pan, so with one
    // in the chain it keeps the stereo image. Without one it is left as it always was, so existing sounds don't change.
    this.panner.channelCount = next.some((e) => e.type === "Auto-pan") ? 2 : 1;
  }
}
