import { lyapunov, type Point, type Sequence, type View } from "./lyapunov";

/**
 * The "wandering listener": a point that drifts across the fractal. Chaos sets a
 * target Lyapunov exponent, and each step moves toward nearby ground whose
 * exponent is closest to that target. At 0% the listener seeks deep stable
 * regions; at 100% it seeks strongly chaotic ones.
 */

export interface Walker extends Point {
  heading: number; // radians
}

/** Chaos 0..1 -> the target λ. */
export function chaosToTargetLambda(chaos: number): number {
  return -1.2 + chaos * 1.6; // -1.2 (very stable) to +0.4 (strongly chaotic)
}

const CANDIDATES = 9;
const TURN_SPREAD = Math.PI * 0.9; // look ahead in a wide arc, not straight back

export function stepWalker(
  w: Walker,
  view: View,
  seq: Sequence,
  chaos: number,
  stepFraction: number,
  random: () => number = Math.random,
): Walker {
  const target = chaosToTargetLambda(chaos);
  const stepA = (view.aMax - view.aMin) * stepFraction;
  const stepB = (view.bMax - view.bMin) * stepFraction;

  let best: Walker | null = null;
  let bestScore = Infinity;
  for (let i = 0; i < CANDIDATES; i++) {
    const turn = ((i / (CANDIDATES - 1)) * 2 - 1) * TURN_SPREAD;
    const heading = w.heading + turn;
    const a = w.a + Math.cos(heading) * stepA;
    const b = w.b + Math.sin(heading) * stepB;
    if (a < view.aMin || a > view.aMax || b < view.bMin || b > view.bMax) continue;
    const l = Math.max(lyapunov(a, b, seq, 60, 200), -3);
    // Prefer matching the target, avoid sharp turns, and add noise so it wanders
    const score = Math.abs(l - target) + Math.abs(turn) * 0.04 + random() * 0.12;
    if (score < bestScore) {
      bestScore = score;
      best = { a, b, heading };
    }
  }
  // Every candidate fell off the edge: turn around
  return best ?? { a: w.a, b: w.b, heading: w.heading + Math.PI };
}
