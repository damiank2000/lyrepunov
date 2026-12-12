import type { ArpPattern } from "./mix";
import { padNotes } from "./chords";
import { MELODY_CEILING } from "./scales";

/**
 * The notes an arpeggiator walks through: the current chord (richer as the garden gets more chaotic, as the pad's is)
 * folded into one octave, then repeated upward for `span` octaves, lowest first. `octave` shifts it by whole octaves.
 */
export function arpPool(chordRoot: number, chaosAmount: number, scale: readonly number[], root: number, octave: number, span: number): number[] {
  const chord = padNotes(chordRoot, "Auto", chaosAmount, scale, root, octave + 1);
  const low = Math.min(...chord);
  const folded = [...new Set(chord.map((n) => low + ((n - low) % 12)))].sort((a, b) => a - b);
  const pool = new Set<number>();
  for (let k = 0; k < span; k++) for (const n of folded) if (n + 12 * k <= MELODY_CEILING) pool.add(n + 12 * k);
  return [...pool].sort((a, b) => a - b);
}

/**
 * Which note of a pool of `length` the `count`th note of the pattern plays. "Up & down" turns round at each end without
 * playing the end note twice. `random` (0..1) is only used by "Random".
 */
export function arpIndex(pattern: Exclude<ArpPattern, "Auto">, count: number, length: number, random: number): number {
  if (length <= 1) return 0;
  switch (pattern) {
    case "Up":
      return count % length;
    case "Down":
      return length - 1 - (count % length);
    case "Up & down": {
      const period = 2 * length - 2;
      const p = count % period;
      return p < length ? p : period - p;
    }
    case "Random":
      return Math.min(length - 1, Math.floor(random * length));
  }
}
