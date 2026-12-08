import * as Tone from "tone";
import { Orbit, type Point, type Sequence } from "../../engine/lyapunov";
import { MELODY_CEILING } from "../scales";

export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
export const midiToFreq = (m: number) => Tone.Frequency(m, "midi").toFrequency();

/**
 * A stable number in 0..1 for an instrument id, or 0 for the original four (whose id is their type),
 * so a second bass or melody starts from a different place in its orbit or cycle and doesn't just
 * double the first.
 */
export function startOffset(id: string, type: string): number {
  if (id === type) return 0;
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619) >>> 0;
  return (h % 10000) / 10000;
}

/** A running orbit for an instrument. The original instruments start at 0.5; others elsewhere, so they differ. */
export function startOrbit(id: string, type: string): Orbit {
  const orbit = new Orbit(3.4, 3.4, [0, 1]);
  const offset = startOffset(id, type);
  if (offset !== 0) orbit.x = 0.1 + offset * 0.8;
  return orbit;
}

export function aim(orbit: Orbit, p: Point, seq: Sequence) {
  orbit.a = p.a;
  orbit.b = p.b;
  orbit.seq = seq;
}

/** Folds a note down by octaves until it is at most the highest pitch worth playing (MIDI 108). */
export function foldToCeiling(note: number): number {
  while (note > MELODY_CEILING) note -= 12;
  return note;
}
