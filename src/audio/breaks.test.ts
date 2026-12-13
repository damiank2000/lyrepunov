import { describe, expect, it } from "vitest";
import { BREAKS, BREAK_IDS, BREAK_PEAK, renderBreak } from "./breaks";

const RATE = 44100;
const rms = (a: Float32Array, from: number, to: number) => {
  let e = 0;
  for (let i = from; i < to; i++) e += a[i] * a[i];
  return Math.sqrt(e / (to - from));
};

describe("breaks", () => {
  it("have unique ids and patterns that fit their length", () => {
    expect(new Set(BREAK_IDS).size).toBe(BREAKS.length);
    for (const b of BREAKS) for (const p of [b.kick, b.snare, b.hat, b.open ?? ".".repeat(16 * b.bars)]) expect(p.length).toBe(16 * b.bars);
  });

  for (const b of BREAKS) {
    describe(b.label, () => {
      const data = renderBreak(b, RATE);

      it("is exactly its bars long at its tempo, loud but not clipping", () => {
        expect(Math.abs(data.length - (b.bars * 4 * 60 * RATE) / b.bpm)).toBeLessThan(16 * b.bars); // rounded to whole steps
        const peak = data.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
        expect(peak).toBeGreaterThan(BREAK_PEAK - 0.01);
        expect(peak).toBeLessThanOrEqual(BREAK_PEAK + 0.001);
      });

      it("has sound in every quarter, so any of four slices is audible", () => {
        const q = data.length / 4;
        for (let i = 0; i < 4; i++) expect(rms(data, Math.floor(i * q), Math.floor((i + 1) * q))).toBeGreaterThan(0.02);
      });

      it("renders the same every time", () => {
        expect(renderBreak(b, RATE)).toEqual(data);
      });
    });
  }

  it("scales with the sample rate", () => {
    const b = BREAKS[0];
    expect(renderBreak(b, 22050).length).toBeCloseTo(renderBreak(b, 44100).length / 2, -1);
  });
});
