/** How the sampler cuts a loop into slices and chooses which to play. Pure, so it can be tested. */

export const SLICE_COUNTS = [4, 8, 16] as const;
export type SliceCount = (typeof SLICE_COUNTS)[number];
export const LOOP_BARS = [1, 2, 4] as const;
export type LoopBars = (typeof LOOP_BARS)[number];

/** Sixteenth-note steps one slice lasts. Always a whole number: 16 × bars is a multiple of every slice count. */
export const stepsPerSlice = (bars: number, slices: number) => (16 * bars) / slices;

/** The slice the loop would be playing at this step if it just ran in order. */
export const naturalSlice = (step: number, bars: number, slices: number) => Math.floor((step % (16 * bars)) / stepsPerSlice(bars, slices));

export interface SliceChoice {
  /** The slice that belongs here, in the loop's own order. */
  natural: number;
  slices: number;
  /** 0..1: how readily the fractal takes over from the loop's own order. */
  scramble: number;
  /** 0 when stable, 1 when strongly chaotic. */
  chaosAmount: number;
  /** The instrument's own running orbit, 0..1. */
  x: number;
  /** The attractor cycle at the listener, as values in 0..1; empty when chaotic. */
  cycle: readonly number[];
  /** How many slices have been chosen so far, which walks a stable region's cycle. */
  count: number;
  /** A random number in 0..1. */
  random: number;
}

export interface ReverseChoice {
  /** 0..1: how readily slices play backwards. */
  reverse: number;
  chaosAmount: number;
  /** A second running orbit of the instrument, 0..1 (its own, so it doesn't mirror the slice choice). */
  y: number;
  cycle: readonly number[];
  count: number;
}

/**
 * Whether this slice plays backwards. The chance grows with chaos, like the scramble's, but nothing is random: the fractal's value
 * is compared with the chance. In a stable region that value walks the attractor's cycle (offset from the slice choice's own
 * walk), so the reversals fall into a repeating pattern; elsewhere it is the second orbit.
 */
export function shouldReverse({ reverse, chaosAmount, y, cycle, count }: ReverseChoice): boolean {
  if (reverse <= 0) return false;
  const chance = reverse * (0.3 + 0.7 * chaosAmount);
  const v = cycle.length ? cycle[(count + 1) % cycle.length] : y;
  return v < chance;
}

/**
 * Picks the slice to play. In calm regions it mostly keeps the loop's order, so the break stays recognisable, and the more
 * chaotic the region the more often the fractal replaces a slice. What replaces it comes from where the listener is: in a stable
 * region, the next value of the attractor's cycle (so the substitutions repeat in a pattern), and otherwise the running orbit.
 */
export function chooseSlice({ natural, slices, scramble, chaosAmount, x, cycle, count, random }: SliceChoice): number {
  const chance = scramble * (0.3 + 0.7 * chaosAmount);
  if (random >= chance) return natural;
  const v = cycle.length ? cycle[count % cycle.length] : x;
  return Math.min(slices - 1, Math.max(0, Math.floor(v * slices)));
}
