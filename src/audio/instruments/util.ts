import * as Tone from "tone";

export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
export const midiToFreq = (m: number) => Tone.Frequency(m, "midi").toFrequency();
