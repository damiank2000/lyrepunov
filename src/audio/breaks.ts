/**
 * Drum breaks the sampler comes with, made in code rather than loaded from files: nothing to download or
 * license, and tiny. Each is a short loop (one or two bars) of a synthesised kick, snare and hats on a
 * 16-step-per-bar grid, rendered to the samples of a mono buffer. Pure and deterministic, so it is testable.
 */

export interface Break {
  id: string;
  label: string;
  /** The tempo the loop is written at. The sampler stretches it to the garden's. */
  bpm: number;
  bars: number;
  /**
   * One string per drum, 16 characters per bar, one per sixteenth: "x" is a full hit, "g" a soft (ghost) one,
   * anything else a rest. "open" marks open-hat hits.
   */
  kick: string;
  snare: string;
  hat: string;
  open?: string;
}

export const BREAKS: readonly Break[] = [
  {
    id: "boom-bap",
    label: "Boom bap (90 bpm)",
    bpm: 90,
    bars: 1,
    kick: "x.....x...x..x..",
    snare: "....x.g.....x.g.",
    hat: "x.x.x.x.x.x.x.xg",
  },
  {
    id: "funk",
    label: "Funk (100 bpm)",
    bpm: 100,
    bars: 1,
    kick: "x..x..x.....x...",
    snare: "....x..g.g..x..g",
    hat: "xgxgxgxgxgxgxgxg",
    open: "..............x.",
  },
  {
    id: "house",
    label: "Four on the floor (124 bpm)",
    bpm: 124,
    bars: 1,
    kick: "x...x...x...x...",
    snare: "....x.......x...",
    hat: "g.g.g.g.g.g.g.g.",
    open: "..x...x...x...x.",
  },
  {
    id: "breakbeat",
    label: "Breakbeat (135 bpm)",
    bpm: 135,
    bars: 1,
    kick: "x.x.......x.....",
    snare: "....x..g.g..x..x",
    hat: "x.xgx.xgx.xgx.xg",
  },
  {
    id: "half-time",
    label: "Half time (70 bpm)",
    bpm: 70,
    bars: 1,
    kick: "x.......x..x....",
    snare: "........x.......",
    hat: "xgxgxgxgxxxxgxgx",
  },
  {
    id: "two-bar-roller",
    label: "Two-bar roller (110 bpm)",
    bpm: 110,
    bars: 2,
    kick: "x..x..x.....x...x.....x..x.x....",
    snare: "....x..g....x......g..g.x..g.x.x",
    hat: "x.x.x.x.x.x.x.xgxgxgx.x.xgxgxgxg",
    open: "..............x...............x.",
  },
];

export const BREAK_IDS = BREAKS.map((b) => b.id);
export const DEFAULT_BREAK = BREAKS[0].id;

/** How loud a break is left at: its loudest sample. Headroom for the mixer, and a soft clip keeps it from going over. */
export const BREAK_PEAK = 0.9;

/** A repeatable stream of noise in -1..1 (a small linear congruential generator), so a break always renders the same. */
function noiseSource(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 2147483648 - 1;
  };
}

/** Adds one drum hit into `out` at `start`, wrapping past the end so a loop's tails run into its beginning. */
function addHit(out: Float32Array, start: number, length: number, level: number, voice: (t: number, i: number) => number, sampleRate: number) {
  for (let i = 0; i < length; i++) out[(start + i) % out.length] += level * voice(i / sampleRate, i);
}

/** The loop, as mono samples between -1 and 1 at `sampleRate`. */
export function renderBreak(brk: Break, sampleRate: number): Float32Array {
  const stepSamples = Math.round((sampleRate * 15) / brk.bpm);
  const steps = 16 * brk.bars;
  const out = new Float32Array(stepSamples * steps);
  const TAU = Math.PI * 2;
  const noise = noiseSource(12345);
  // The same noise tape for every hit of a kind, so each hit sounds the same (as a sampled drum does)
  const snareNoise = Array.from({ length: Math.round(sampleRate * 0.3) }, noise);
  const hatNoise = Array.from({ length: Math.round(sampleRate * 0.5) }, noise);
  const level = (c: string) => (c === "x" ? 1 : c === "g" ? 0.35 : 0);

  const kick = (t: number) => {
    const phase = TAU * (45 * t + (110 / 38) * (1 - Math.exp(-38 * t))); // a pitch that falls from about 155 Hz to 45 Hz
    return Math.sin(phase) * Math.exp(-t * 9);
  };
  const snare = (t: number, i: number) => 0.55 * snareNoise[i] * Math.exp(-t * 24) + 0.5 * Math.sin(TAU * 185 * t) * Math.exp(-t * 32);
  const hat = (decay: number) => (_t: number, i: number) => {
    // Noise with its low end taken off (the difference between neighbouring samples), for a bright, thin tick
    const d = hatNoise[i] - (hatNoise[i - 1] ?? 0);
    return 0.35 * d * Math.exp(-(i / sampleRate) * decay);
  };
  const closed = hat(70);
  const open = hat(12);

  for (let s = 0; s < steps; s++) {
    const at = s * stepSamples;
    const k = level(brk.kick[s] ?? "");
    if (k) addHit(out, at, Math.round(sampleRate * 0.4), k * 0.9, kick, sampleRate);
    const sn = level(brk.snare[s] ?? "");
    if (sn) addHit(out, at, Math.round(sampleRate * 0.25), sn * 0.8, snare, sampleRate);
    const h = level(brk.hat[s] ?? "");
    if (h) addHit(out, at, Math.round(sampleRate * 0.08), h * 0.8, closed, sampleRate);
    const o = level(brk.open?.[s] ?? "");
    if (o) addHit(out, at, Math.round(sampleRate * 0.35), o * 0.8, open, sampleRate);
  }

  let peak = 0;
  for (const v of out) peak = Math.max(peak, Math.abs(v));
  if (peak > 0) for (let i = 0; i < out.length; i++) out[i] = Math.tanh((out[i] / peak) * 1.4) * (BREAK_PEAK / Math.tanh(1.4));
  return out;
}
