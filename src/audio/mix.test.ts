import { describe, expect, it } from "vitest";
import {
  cutoffToFrequency,
  DEFAULT_MELODY_VOICE,
  DEFAULT_MIX,
  lfoFrequency,
  resonanceToQ,
  sanitizeMelodyVoice,
  sanitizeMix,
} from "./mix";

describe("sanitizeMix", () => {
  it("returns the default mix for missing or junk data", () => {
    expect(sanitizeMix(undefined)).toEqual(DEFAULT_MIX);
    expect(sanitizeMix("junk")).toEqual(DEFAULT_MIX);
    expect(sanitizeMix({ bass: null })).toEqual(DEFAULT_MIX);
  });

  it("keeps valid values and fixes invalid ones per field", () => {
    const mix = sanitizeMix({
      melody: {
        volume: -6,
        pan: -0.5,
        reverb: 0.9,
        delay: 2,
        filterType: "highpass",
        cutoff: "x",
        resonance: 0.6,
        slope: 24,
        lfoRate: "1 bar",
        lfoDepth: 0.8,
        character: "Chorus",
        amount: 0.7,
      },
      percussion: { volume: -100, character: "Flanger", filterType: "notch", slope: 48, lfoRate: "1/3" },
    });
    expect(mix.melody).toEqual({
      volume: -6,
      pan: -0.5,
      reverb: 0.9,
      delay: 1,
      filterType: "highpass",
      cutoff: DEFAULT_MIX.melody.cutoff,
      resonance: 0.6,
      slope: 24,
      lfoRate: "1 bar",
      lfoDepth: 0.8,
      character: "Chorus",
      amount: 0.7,
    });
    expect(mix.percussion).toMatchObject({ volume: -40, character: "None", filterType: "lowpass", slope: 12, lfoRate: "Off" });
    expect(mix.bass).toEqual(DEFAULT_MIX.bass);
  });

  it("carries an older mix's tone setting over as the low-pass cutoff", () => {
    const mix = sanitizeMix({ texture: { tone: 0.3 } });
    expect(mix.texture.cutoff).toBe(0.3);
    expect(mix.texture.filterType).toBe("lowpass");
  });
});

describe("sanitizeMelodyVoice", () => {
  it("defaults, keeps valid values and rejects unknown waveforms", () => {
    expect(sanitizeMelodyVoice(undefined)).toEqual(DEFAULT_MELODY_VOICE);
    expect(sanitizeMelodyVoice({ waveform: "Supersaw", envAmount: 0.6, envDecay: 3 })).toEqual({
      waveform: "Supersaw",
      envAmount: 0.6,
      envDecay: 1,
    });
    expect(sanitizeMelodyVoice({ waveform: "Kazoo" }).waveform).toBe("Auto");
  });
});

describe("filter mappings", () => {
  it("maps cutoff exponentially from 20 Hz to 20 kHz", () => {
    expect(cutoffToFrequency(0)).toBeCloseTo(20);
    expect(cutoffToFrequency(1)).toBeCloseTo(20000);
    expect(cutoffToFrequency(0.5)).toBeCloseTo(Math.sqrt(20 * 20000));
    expect(cutoffToFrequency(5)).toBeCloseTo(20000);
  });

  it("maps resonance to a Q that peaks lower for steeper slopes", () => {
    expect(resonanceToQ(0, 12)).toBeCloseTo(0.7);
    expect(resonanceToQ(1, 12)).toBeCloseTo(18);
    expect(resonanceToQ(1, 24)).toBeCloseTo(10);
  });

  it("syncs the sweep to the tempo", () => {
    expect(lfoFrequency("Off", 120)).toBe(0);
    expect(lfoFrequency("¼ note", 120)).toBe(2); // 2 beats per second
    expect(lfoFrequency("1 bar", 120)).toBe(0.5);
    expect(lfoFrequency("4 bars", 96)).toBeCloseTo(0.1);
  });
});
