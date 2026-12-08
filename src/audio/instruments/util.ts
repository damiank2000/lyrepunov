import * as Tone from "tone";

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
