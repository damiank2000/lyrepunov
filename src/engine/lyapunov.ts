/**
 * Lyapunov fractal maths.
 *
 * A Lyapunov fractal drives the logistic map x -> r·x·(1-x), where r alternates
 * between two values a and b following a sequence such as "AB" or "AABAB".
 * The Lyapunov exponent λ measures how fast nearby orbits diverge:
 *   λ < 0  stable (orbit settles onto a fixed point or cycle)
 *   λ > 0  chaotic (orbit never settles)
 */

/** A sequence of 0s (use a) and 1s (use b). */
export type Sequence = number[];

export interface View {
  aMin: number;
  aMax: number;
  bMin: number;
  bMax: number;
}

export interface Point {
  a: number;
  b: number;
}

export const MAX_SEQUENCE_LENGTH = 64;
export const DEFAULT_VIEW: View = { aMin: 2, aMax: 4, bMin: 2, bMax: 4 };

/** Parses "AABAB" style text. Returns null if it isn't a valid A/B sequence. */
export function parseSequence(text: string): Sequence | null {
  const clean = text.toUpperCase().replace(/\s+/g, "");
  if (clean.length === 0 || clean.length > MAX_SEQUENCE_LENGTH) return null;
  if (!/^[AB]+$/.test(clean)) return null;
  return [...clean].map((c) => (c === "A" ? 0 : 1));
}

const MIN_DERIVATIVE = 1e-7;

/** Lyapunov exponent at (a, b). Mirrors the WebGL shader so sound matches image. */
export function lyapunov(a: number, b: number, seq: Sequence, warmup = 100, iterations = 400): number {
  let x = 0.5;
  let sum = 0;
  let si = 0;
  for (let n = 0; n < warmup + iterations; n++) {
    const r = seq[si] === 0 ? a : b;
    si = (si + 1) % seq.length;
    if (n >= warmup) sum += Math.log(Math.max(Math.abs(r * (1 - 2 * x)), MIN_DERIVATIVE));
    x = r * x * (1 - x);
  }
  return sum / iterations;
}

/**
 * The attractor's cycle at (a, b), as the x values of one period, measured in
 * whole passes of the sequence. Returns an empty array when the orbit is
 * aperiodic (chaotic) or the period is longer than maxPeriod.
 */
export function attractorCycle(a: number, b: number, seq: Sequence, maxPeriod = 16, warmup = 1000): number[] {
  const orbit = new Orbit(a, b, seq);
  for (let i = 0; i < warmup; i++) orbit.step();
  // Sample once per full pass of the sequence so the cycle is in "sequence time"
  const samples: number[] = [];
  for (let i = 0; i < maxPeriod * 2; i++) {
    for (let j = 0; j < seq.length; j++) orbit.step();
    samples.push(orbit.x);
  }
  for (let p = 1; p <= maxPeriod; p++) {
    let periodic = true;
    for (let i = 0; i + p < samples.length; i++) {
      if (Math.abs(samples[i] - samples[i + p]) > 1e-4) {
        periodic = false;
        break;
      }
    }
    if (periodic) return samples.slice(0, p);
  }
  return [];
}

/**
 * A running orbit of the forced logistic map. The audio engine steps it once
 * per musical tick. (a, b) can change while it runs, so the music moves smoothly
 * from one region to another instead of jumping.
 */
export class Orbit {
  x = 0.5;
  private si = 0;

  constructor(
    public a: number,
    public b: number,
    public seq: Sequence,
  ) {}

  step(): number {
    const r = this.seq[this.si % this.seq.length] === 0 ? this.a : this.b;
    this.si = (this.si + 1) % this.seq.length;
    this.x = r * this.x * (1 - this.x);
    // Escapes outside the unit interval (r > 4 or a bad start) are re-seeded
    if (!(this.x > 0 && this.x < 1)) this.x = 0.5 + (Math.random() - 0.5) * 0.1;
    return this.x;
  }
}
