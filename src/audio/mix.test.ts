import { describe, expect, it } from "vitest";
import { DEFAULT_MIX, sanitizeMix, toneToFrequency } from "./mix";

describe("sanitizeMix", () => {
  it("returns the default mix for missing or junk data", () => {
    expect(sanitizeMix(undefined)).toEqual(DEFAULT_MIX);
    expect(sanitizeMix("junk")).toEqual(DEFAULT_MIX);
    expect(sanitizeMix({ bass: null })).toEqual(DEFAULT_MIX);
  });

  it("keeps valid values and fixes invalid ones per field", () => {
    const mix = sanitizeMix({
      melody: { volume: -6, pan: -0.5, reverb: 0.9, delay: 2, tone: "x", character: "Chorus", amount: 0.7 },
      percussion: { volume: -100, character: "Flanger" },
    });
    expect(mix.melody).toEqual({ volume: -6, pan: -0.5, reverb: 0.9, delay: 1, tone: DEFAULT_MIX.melody.tone, character: "Chorus", amount: 0.7 });
    expect(mix.percussion.volume).toBe(-24);
    expect(mix.percussion.character).toBe("None");
    expect(mix.bass).toEqual(DEFAULT_MIX.bass);
  });
});

describe("toneToFrequency", () => {
  it("maps 0..1 exponentially from 80 Hz to 20 kHz", () => {
    expect(toneToFrequency(0)).toBeCloseTo(80);
    expect(toneToFrequency(1)).toBeCloseTo(20000);
    expect(toneToFrequency(0.5)).toBeCloseTo(Math.sqrt(80 * 20000));
    expect(toneToFrequency(5)).toBeCloseTo(20000);
  });
});
