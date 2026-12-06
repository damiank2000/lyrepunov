import { describe, expect, it } from "vitest";
import { attractorCycle, lyapunov, Orbit, parseSequence } from "./lyapunov";
import { chaosToTargetLambda, stepWalker } from "./listener";

const A = [0]; // constant r = a

describe("parseSequence", () => {
  it("parses A/B text, case and whitespace insensitive", () => {
    expect(parseSequence("ab Ba")).toEqual([0, 1, 1, 0]);
  });
  it("rejects empty or invalid text", () => {
    expect(parseSequence("")).toBeNull();
    expect(parseSequence("ABC")).toBeNull();
    expect(parseSequence("A".repeat(65))).toBeNull();
  });
});

describe("lyapunov", () => {
  it("approaches ln 2 near the fully chaotic logistic map (r → 4)", () => {
    expect(lyapunov(3.9999, 3.9999, A, 100, 20000)).toBeCloseTo(Math.LN2, 1);
  });
  it("is negative in the stable period-2 region (r = 3.2)", () => {
    expect(lyapunov(3.2, 3.2, A)).toBeLessThan(0);
  });
  it("is positive in the chaotic band (r = 3.9)", () => {
    expect(lyapunov(3.9, 3.9, A)).toBeGreaterThan(0);
  });
});

describe("attractorCycle", () => {
  it("finds period 1, 2 and 4 cycles", () => {
    expect(attractorCycle(2.8, 2.8, A)).toHaveLength(1);
    expect(attractorCycle(3.2, 3.2, A)).toHaveLength(2);
    expect(attractorCycle(3.5, 3.5, A)).toHaveLength(4);
  });
  it("returns no cycle when chaotic", () => {
    expect(attractorCycle(3.9, 3.9, A)).toEqual([]);
  });
});

describe("Orbit", () => {
  it("stays inside the unit interval", () => {
    const orbit = new Orbit(3.99, 3.7, [0, 1]);
    for (let i = 0; i < 1000; i++) {
      const x = orbit.step();
      expect(x).toBeGreaterThan(0);
      expect(x).toBeLessThan(1);
    }
  });
});

describe("stepWalker", () => {
  const view = { aMin: 2, aMax: 4, bMin: 2, bMax: 4 };
  it("stays within the view", () => {
    let w = { a: 3.9, b: 3.9, heading: 0 };
    for (let i = 0; i < 200; i++) {
      w = stepWalker(w, view, [0, 1], 0.5, 0.02);
      expect(w.a).toBeGreaterThanOrEqual(2);
      expect(w.a).toBeLessThanOrEqual(4);
      expect(w.b).toBeGreaterThanOrEqual(2);
      expect(w.b).toBeLessThanOrEqual(4);
    }
  });
  it("drifts toward chaos when Chaos is high and stability when low", () => {
    const meanLambda = (chaos: number) => {
      let w = { a: 3.4, b: 3.4, heading: 0 };
      let total = 0;
      for (let i = 0; i < 300; i++) {
        w = stepWalker(w, view, [0, 1], chaos, 0.01);
        if (i >= 100) total += Math.max(lyapunov(w.a, w.b, [0, 1]), -3);
      }
      return total / 200;
    };
    expect(meanLambda(1)).toBeGreaterThan(meanLambda(0));
    expect(chaosToTargetLambda(0)).toBeLessThan(0);
    expect(chaosToTargetLambda(1)).toBeGreaterThan(0);
  });
});
