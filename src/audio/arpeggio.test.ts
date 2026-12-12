import { describe, expect, it } from "vitest";
import { arpIndex, arpPool } from "./arpeggio";
import { MELODY_CEILING, SCALES } from "./scales";

const major = SCALES[Object.keys(SCALES)[0] as keyof typeof SCALES];

describe("arpPool", () => {
  it("climbs a chord through the span, lowest first, with no repeats", () => {
    for (const span of [1, 2, 3]) {
      const pool = arpPool(0, 0, major, 0, 0, span);
      expect(pool.length).toBe(3 * span); // a triad when stable
      expect([...pool].sort((a, b) => a - b)).toEqual(pool);
      expect(new Set(pool).size).toBe(pool.length);
      expect(pool[pool.length - 1] - pool[0]).toBeLessThan(12 * span);
    }
  });

  it("gets richer as the garden gets more chaotic, and shifts by whole octaves", () => {
    expect(arpPool(0, 1, major, 0, 0, 1).length).toBeGreaterThan(arpPool(0, 0, major, 0, 0, 1).length);
    expect(arpPool(0, 0, major, 0, 1, 2)).toEqual(arpPool(0, 0, major, 0, 0, 2).map((n) => n + 12));
  });

  it("never goes above the highest pitch worth playing", () => {
    expect(Math.max(...arpPool(4, 1, major, 11, 2, 3))).toBeLessThanOrEqual(MELODY_CEILING);
  });
});

describe("arpIndex", () => {
  const run = (pattern: Parameters<typeof arpIndex>[0], n: number, count: number) => Array.from({ length: count }, (_, i) => arpIndex(pattern, i, n, 0.5));

  it("goes up, or down, and wraps", () => {
    expect(run("Up", 3, 7)).toEqual([0, 1, 2, 0, 1, 2, 0]);
    expect(run("Down", 3, 7)).toEqual([2, 1, 0, 2, 1, 0, 2]);
  });

  it("turns round at each end without repeating the end note", () => {
    expect(run("Up & down", 4, 9)).toEqual([0, 1, 2, 3, 2, 1, 0, 1, 2]);
    expect(run("Up & down", 2, 5)).toEqual([0, 1, 0, 1, 0]);
  });

  it("picks from the pool at random, and copes with a pool of one", () => {
    expect(arpIndex("Random", 0, 4, 0)).toBe(0);
    expect(arpIndex("Random", 0, 4, 0.999)).toBe(3);
    for (const p of ["Up", "Down", "Up & down", "Random"] as const) expect(arpIndex(p, 5, 1, 0.7)).toBe(0);
  });
});
