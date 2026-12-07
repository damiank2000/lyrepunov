import { describe, expect, it } from "vitest";
import { degreeToMidi, MELODY_BASE_OCTAVE, MELODY_CEILING, melodyMidi, SCALES } from "./scales";

const scale = SCALES["Minor pentatonic"];

describe("melodyMidi", () => {
  it("is the melody's usual note at the default octave", () => {
    for (let degree = 0; degree <= scale.length * 3; degree++) {
      expect(melodyMidi(degree, scale, 0, 0)).toBe(degreeToMidi(degree, scale, 0, MELODY_BASE_OCTAVE));
    }
  });

  it("moves in whole octaves", () => {
    expect(melodyMidi(3, scale, 9, 1)).toBe(melodyMidi(3, scale, 9, 0) + 12);
    expect(melodyMidi(3, scale, 9, -2)).toBe(melodyMidi(3, scale, 9, 0) - 24);
  });

  it("never passes the ceiling, whatever the degree, key and octave", () => {
    for (let root = 0; root < 12; root++) {
      for (let degree = 0; degree <= scale.length * 3; degree++) {
        for (const octave of [-2, -1, 0, 1, 2]) {
          const note = melodyMidi(degree, scale, root, octave);
          expect(note).toBeLessThanOrEqual(MELODY_CEILING);
          expect(note).toBeGreaterThanOrEqual(24);
        }
      }
    }
  });

  it("folds a too-high note down by whole octaves, keeping its pitch class", () => {
    const top = scale.length * 3;
    const raw = degreeToMidi(top, scale, 11, MELODY_BASE_OCTAVE + 2);
    expect(raw).toBeGreaterThan(MELODY_CEILING);
    const folded = melodyMidi(top, scale, 11, 2);
    expect((raw - folded) % 12).toBe(0);
  });
});
