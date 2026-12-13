/**
 * The sample the sampler plays when a garden uses "Your sample". It lives in memory for the session only: audio is
 * too big for saved gardens and share links, so a garden remembers only that it used one.
 */

export interface CustomSample {
  name: string;
  /** Mono, -1..1. */
  data: Float32Array;
  sampleRate: number;
}

let custom: CustomSample | null = null;
/** Changes whenever the custom sample does, so instruments know to rebuild their buffer. */
let version = 0;

export const getCustomSample = () => custom;
export const customSampleVersion = () => version;
export function setCustomSample(sample: CustomSample | null) {
  custom = sample;
  version++;
}

/** The longest sample accepted, in seconds. */
export const MAX_SAMPLE_SECONDS = 30;

/** Mixes decoded audio down to mono. */
export function toMono(channels: Float32Array[]): Float32Array {
  if (channels.length === 1) return channels[0];
  const out = new Float32Array(channels[0].length);
  for (const c of channels) for (let i = 0; i < out.length; i++) out[i] += c[i] / channels.length;
  return out;
}

/** The number of bars (1, 2 or 4) that makes a loop of this length closest to a usual tempo (about 110 bpm). */
export function guessBars(seconds: number): 1 | 2 | 4 {
  const bpm = (bars: number) => (bars * 4 * 60) / seconds;
  let best: 1 | 2 | 4 = 1;
  for (const bars of [1, 2, 4] as const) if (Math.abs(Math.log(bpm(bars) / 110)) < Math.abs(Math.log(bpm(best) / 110))) best = bars;
  return best;
}
