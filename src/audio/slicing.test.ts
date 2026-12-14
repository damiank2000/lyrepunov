import { describe, expect, it } from "vitest";
import { chooseSlice, shouldReverse, LOOP_BARS, naturalSlice, SLICE_COUNTS, stepsPerSlice, type SliceChoice } from "./slicing";
import { guessBars } from "./samples";

describe("slices", () => {
  it("are always a whole number of steps long", () => {
    for (const bars of LOOP_BARS) for (const n of SLICE_COUNTS) expect(Number.isInteger(stepsPerSlice(bars, n))).toBe(true);
    expect(stepsPerSlice(1, 16)).toBe(1);
    expect(stepsPerSlice(2, 8)).toBe(4);
    expect(stepsPerSlice(1, 4)).toBe(4);
  });

  it("follow the loop in order, and wrap each time it comes round", () => {
    expect([0, 4, 8, 12, 16, 20].map((s) => naturalSlice(s, 1, 4))).toEqual([0, 1, 2, 3, 0, 1]);
    expect([0, 2, 4, 30, 32].map((s) => naturalSlice(s, 2, 16))).toEqual([0, 1, 2, 15, 0]);
  });
});

describe("chooseSlice", () => {
  const base: SliceChoice = { natural: 3, slices: 8, scramble: 1, chaosAmount: 1, x: 0.5, cycle: [], count: 0, random: 0 };

  it("keeps the loop\x27s order when scramble is 0", () => {
    expect(chooseSlice({ ...base, scramble: 0, random: 0 })).toBe(3);
  });

  it("keeps the loop\x27s order whenever the dice say so", () => {
    expect(chooseSlice({ ...base, scramble: 0.5, chaosAmount: 0, random: 0.9 })).toBe(3); // 0.15 chance, so 0.9 is a miss
  });

  it("takes the slice from the orbit when chaotic", () => {
    expect(chooseSlice({ ...base, x: 0.5 })).toBe(4);
    expect(chooseSlice({ ...base, x: 0 })).toBe(0);
    expect(chooseSlice({ ...base, x: 1 })).toBe(7); // never past the last slice
  });

  it("walks the attractor\x27s cycle in a stable region, repeating", () => {
    const cycle = [0.1, 0.6, 0.9];
    const pick = (count: number) => chooseSlice({ ...base, chaosAmount: 0.4, cycle, count, x: 0.99 });
    expect([0, 1, 2, 3, 4, 5].map(pick)).toEqual([0, 4, 7, 0, 4, 7]);
  });

  it("substitutes more often the more chaotic it is", () => {
    const hits = (chaosAmount: number) => Array.from({ length: 100 }, (_, i) => chooseSlice({ ...base, scramble: 1, chaosAmount, random: i / 100, x: 0 }) !== 3).filter(Boolean).length;
    expect(hits(1)).toBeGreaterThan(hits(0));
    expect(hits(0)).toBe(30);
    expect(hits(1)).toBe(100);
  });
});

describe("guessBars", () => {
  it("picks the length that makes a loop closest to a usual tempo", () => {
    expect(guessBars(2.67)).toBe(1); // 90 bpm for one bar
    expect(guessBars(8.0)).toBe(4); // 120 bpm for four bars
    expect(guessBars(4.36)).toBe(2); // 110 bpm for two bars
  });
});

describe("shouldReverse", () => {
  const base = { reverse: 1, chaosAmount: 1, y: 0.5, cycle: [] as number[], count: 0 };
  it("never reverses at 0", () => {
    expect(shouldReverse({ ...base, reverse: 0, y: 0 })).toBe(false);
  });
  it("compares the orbit with a chance that grows with chaos", () => {
    expect(shouldReverse({ ...base, reverse: 0.5, chaosAmount: 1, y: 0.4 })).toBe(true); // chance 0.5
    expect(shouldReverse({ ...base, reverse: 0.5, chaosAmount: 1, y: 0.6 })).toBe(false);
    expect(shouldReverse({ ...base, reverse: 0.5, chaosAmount: 0, y: 0.2 })).toBe(false); // chance 0.15
    expect(shouldReverse({ ...base, reverse: 0.5, chaosAmount: 0, y: 0.1 })).toBe(true);
  });
  it("walks the cycle in a stable region, offset from the slice choice's walk", () => {
    const cycle = [0.9, 0.1, 0.9];
    expect([0, 1, 2, 3].map((count) => shouldReverse({ ...base, reverse: 0.5, cycle, count, y: 0 }))).toEqual([true, false, false, true]);
  });
});
