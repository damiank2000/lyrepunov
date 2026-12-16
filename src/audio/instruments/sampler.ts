import * as Tone from "tone";
import type { Point, Sequence } from "../../engine/lyapunov";
import { BREAKS, DEFAULT_BREAK, renderBreak } from "../breaks";
import { DEFAULT_SAMPLER_VOICE } from "../mix";
import { getSample } from "../samples";
import { chooseSlice, naturalSlice, shouldReverse, stepsPerSlice } from "../slicing";
import { InstrumentBase } from "./base";
import type { ApplyContext, TickContext } from "./types";
import { aim, lerp, startOrbit } from "./util";

const RENDER_RATE = 44100;
/** Fade at the start and end of each slice, so cutting into a loop doesn't click. */
const FADE_IN = 0.002;
const FADE_OUT = 0.012;

/** Built-in breaks are made once per page and shared by every sampler. */
const rendered = new Map<string, Float32Array>();
function builtIn(id: string): Float32Array {
  let data = rendered.get(id);
  if (!data) rendered.set(id, (data = renderBreak(BREAKS.find((b) => b.id === id)!, RENDER_RATE)));
  return data;
}

/**
 * Plays slices of a loop. The loop is cut into 4, 8 or 16 equal slices and one plays on each slice-length of the beat.
 * By default each is the one the loop itself would play; the fractal takes over more as the garden gets more chaotic,
 * choosing from the attractor's cycle in stable regions and from its own running orbit elsewhere. The loop is stretched
 * to fit the garden's tempo, so it always lines up with the beat.
 */
export class SamplerInstrument extends InstrumentBase {
  readonly type = "sampler" as const;
  private orbit = startOrbit(this.config.id, "sampler");
  /** Decides which slices play backwards. */
  private reverseOrbit = startOrbit(this.config.id, "sampler-reverse");
  private count = 0;
  private buffer: AudioBuffer | undefined;
  /** The same sound back to front, made along with `buffer`. */
  private backwards: AudioBuffer | undefined;
  /** What `buffer` was made from, to know when it is out of date. */
  private builtFor = "";
  /** The loop's length in bars: a break's own, or the voice's setting for your own sample. */
  private bars = 1;

  private get voice() {
    return this.config.sampler ?? DEFAULT_SAMPLER_VOICE;
  }

  // Free-form: a soft bed. Melodic: forward, like the percussion.
  protected baseDb(structure: number) {
    return lerp(-16, -9, structure);
  }

  setListener(p: Point, seq: Sequence) {
    aim(this.orbit, p, seq);
    aim(this.reverseOrbit, p, seq);
  }

  /** Makes the buffer for the chosen sample if it isn't already the one in use. */
  private ensureBuffer() {
    const { sample, bars, customId } = this.voice;
    const mine = sample === "custom" ? getSample(customId) : null;
    const key = mine ? `custom:${customId}` : `break:${sample === "custom" ? DEFAULT_BREAK : sample}`;
    if (key === this.builtFor && this.buffer) return;
    this.builtFor = key;
    let data: Float32Array;
    let rate = RENDER_RATE;
    if (mine) {
      data = mine.data;
      rate = mine.sampleRate;
      this.bars = bars;
    } else {
      const id = sample === "custom" ? DEFAULT_BREAK : sample;
      data = builtIn(id);
      this.bars = BREAKS.find((b) => b.id === id)?.bars ?? 1;
    }
    const buffer = Tone.getContext().createBuffer(1, data.length, rate);
    buffer.copyToChannel(data, 0);
    this.buffer = buffer;
    const back = Tone.getContext().createBuffer(1, data.length, rate);
    back.copyToChannel(data.slice().reverse(), 0);
    this.backwards = back;
  }

  protected applyVoice(_a: ApplyContext) {
    this.ensureBuffer();
  }

  start() {}
  stop() {}
  protected disposeVoice() {}

  protected play({ time, step, sixteenth, chaosAmount, cycle }: TickContext) {
    // Stepped even while silent, so it keeps its place
    const x = this.orbit.step();
    const y = this.reverseOrbit.step();
    if (this.silent) return;
    this.ensureBuffer();
    const buffer = this.buffer;
    const backwards = this.backwards;
    if (!buffer || !backwards) return;
    const { slices, scramble, reverse, pitch } = this.voice;
    const length = stepsPerSlice(this.bars, slices);
    if (step % length !== 0) return;
    const slice = chooseSlice({
      natural: naturalSlice(step, this.bars, slices),
      slices,
      scramble,
      chaosAmount,
      x,
      cycle,
      count: this.count,
      random: Math.random(),
    });
    const flipped = shouldReverse({ reverse, chaosAmount, y, cycle, count: this.count });
    this.count++;
    // Stretched so the whole loop fills `bars` bars at the garden's tempo
    const fit = buffer.duration / (this.bars * 16 * sixteenth);
    // Pitching changes the speed too, so a slice runs short (up) or is cut off (down) rather than overlapping its neighbours
    const rate = fit * 2 ** (pitch / 12);
    const playFor = Math.min(length * sixteenth, buffer.duration / slices / rate);
    const source = new Tone.ToneBufferSource({ url: flipped ? backwards : buffer, playbackRate: rate, fadeIn: FADE_IN, fadeOut: FADE_OUT });
    source.connect(this.channel.input);
    const velocity = 0.75 + 0.25 * x;
    // A backwards slice sits at the mirror-image place in the reversed buffer
    const from = flipped ? slices - 1 - slice : slice;
    source.start(time, (from * buffer.duration) / slices, playFor, velocity);
    // (Tone's onended fires when the stop is scheduled, not when it happens, so it can't be used to clean up)
    setTimeout(() => source.dispose(), Math.max(0, time - Tone.now() + playFor + FADE_OUT + 0.25) * 1000);
    this.host.flash(this.id, time);
  }
}
