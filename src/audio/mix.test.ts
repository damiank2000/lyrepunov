import { describe, expect, it } from "vitest";
import {
  DEFAULT_REVERB,
  reverbDecaySeconds,
  reverbGain,
  sanitizeReverb,
  ATTACK_LIMITS,
  cutoffToFrequency,
  DECAY_LIMITS,
  DEFAULT_MELODY_VOICE,
  DEFAULT_MIX,
  sanitizeChannelMix,
  lfoFrequency,
  melodyEnvelope,
  RELEASE_LIMITS,
  resonanceToQ,
  sanitizeMelodyVoice,
  sanitizeMix,
  addableInstrument,
  DEFAULT_INSTRUMENTS,
  MAX_INSTRUMENTS,
  MAX_EFFECTS,
  EFFECT_TYPES,
  defaultEffect,
  isLfoEffect,
  sanitizeTextureVoice,
  textureLevels,
  DEFAULT_TEXTURE_VOICE,
  sanitizeArpVoice,
  DEFAULT_ARP_VOICE,
  sanitizeSamplerVoice,
  DEFAULT_SAMPLER_VOICE,
} from "./mix";

// Gardens saved before instruments were a list had these four layers only
const { noise: _noise, pad: _pad, arpeggiator: _arp, sampler: _sampler, ...LEGACY_DEFAULT_MIX } = DEFAULT_MIX;

describe("sanitizeMix", () => {
  it("returns the default mix for missing or junk data", () => {
    expect(sanitizeMix(undefined)).toEqual(LEGACY_DEFAULT_MIX);
    expect(sanitizeMix("junk")).toEqual(LEGACY_DEFAULT_MIX);
    expect(sanitizeMix({ bass: null })).toEqual(LEGACY_DEFAULT_MIX);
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
      // The strip had a filter sweep, which is now an effect that takes over the filter's settings
      // (the cutoff "x" was invalid, so the default, wide open); the strip's own filter is left open
      filterType: "lowpass",
      cutoff: 1,
      resonance: 0,
      slope: 12,
      effects: [
        { ...defaultEffect("Chorus"), amount: 0.7 }, // the older single character and amount become a chain of one
        { ...defaultEffect("Filter sweep"), amount: 0.8, rate: "1 bar", filterType: "highpass", cutoff: DEFAULT_MIX.melody.cutoff, resonance: 0.6, slope: 24 },
      ],
    });
    expect(mix.percussion).toMatchObject({ volume: -40, effects: [], filterType: "lowpass", slope: 12 });
    expect(mix.bass).toEqual(DEFAULT_MIX.bass);
  });

  it("loads mixes saved with a single effect (character and amount) as a chain of one", () => {
    expect(sanitizeMix({ bass: { character: "Phaser", amount: 0.2 } }).bass.effects).toEqual([{ ...defaultEffect("Phaser"), amount: 0.2 }]);
    expect(sanitizeMix({ bass: { character: "Distortion" } }).bass.effects).toEqual([{ type: "Distortion", amount: 0.5 }]);
    expect(sanitizeMix({ bass: { character: "None", amount: 0.9 } }).bass.effects).toEqual([]);
    expect(sanitizeMix({ bass: { character: "Flanger" } }).bass.effects).toEqual([]); // unknown: the default (none)
  });

  it("keeps an effect chain in order, with amounts clamped", () => {
    const { effects } = sanitizeMix({
      bass: { effects: [{ type: "Distortion", amount: 2 }, { type: "Chorus", amount: 0.3 }, { type: "Phaser" }] },
    }).bass;
    expect(effects).toEqual([
      { type: "Distortion", amount: 1 },
      { ...defaultEffect("Chorus"), amount: 0.3 },
      { ...defaultEffect("Phaser"), amount: 0.5 }, // a missing amount gets the default
    ]);
  });

  it("drops unknown effects from a chain, and caps its length", () => {
    const junk = [null, 5, { type: "Flanger" }, { type: "None" }, { amount: 0.5 }];
    expect(sanitizeMix({ bass: { effects: junk } }).bass.effects).toEqual([]);
    const many = Array.from({ length: 10 }, () => ({ type: "Chorus", amount: 0.4 }));
    expect(sanitizeMix({ bass: { effects: many } }).bass.effects).toHaveLength(MAX_EFFECTS);
  });

  it("prefers an effect chain over the older single effect, and an empty chain stays empty", () => {
    expect(sanitizeMix({ bass: { effects: [], character: "Chorus", amount: 1 } }).bass.effects).toEqual([]);
    expect(sanitizeMix({ bass: { effects: [{ ...defaultEffect("Phaser"), amount: 0.1 }], character: "Chorus" } }).bass.effects).toEqual([{ ...defaultEffect("Phaser"), amount: 0.1 }]);
  });

  it("turns a strip's own filter sweep into a Filter sweep effect, leaving the filter open", () => {
    const { bass, melody } = sanitizeMix({
      bass: { filterType: "bandpass", cutoff: 0.4, resonance: 0.5, slope: 24, lfoRate: "½ note", lfoDepth: 0.25, effects: [{ type: "Phaser", amount: 0.2 }] },
      melody: { cutoff: 0.3, lfoRate: "Off", lfoDepth: 0.9 }, // no sweep: the filter is untouched
    });
    expect(bass.effects).toEqual([
      { ...defaultEffect("Phaser"), amount: 0.2 },
      { type: "Filter sweep", amount: 0.25, rate: "½ note", wave: "sine", filterType: "bandpass", cutoff: 0.4, resonance: 0.5, slope: 24 },
    ]);
    expect([bass.filterType, bass.cutoff, bass.resonance, bass.slope]).toEqual(["lowpass", 1, 0, 12]);
    expect(melody.effects).toEqual([]);
    expect(melody.cutoff).toBe(0.3);
    // a sweep of no depth did nothing, so the filter stays as it was
    expect(sanitizeMix({ bass: { cutoff: 0.3, lfoRate: "1 bar", lfoDepth: 0 } }).bass).toMatchObject({ cutoff: 0.3, effects: [] });
    // saving what was loaded and loading it again changes nothing
    const again = sanitizeMix(JSON.parse(JSON.stringify({ bass })));
    expect(again.bass).toEqual(bass);
  });

  it("loads the old Auto-filter effect as a Filter sweep, and drops it when it was dry", () => {
    const [fx] = sanitizeMix({ bass: { character: "Auto-filter", amount: 0.6 } }).bass.effects;
    expect(fx).toMatchObject({ type: "Filter sweep", rate: "2 bars", filterType: "lowpass", wave: "sine" });
    expect(sanitizeMix({ bass: { effects: [{ type: "Auto-filter", amount: 1 }] } }).bass.effects[0].type).toBe("Filter sweep");
    expect(sanitizeMix({ bass: { character: "Auto-filter", amount: 0 } }).bass.effects).toEqual([]);
  });

  it("keeps the settings of the LFO effects, and fixes invalid ones", () => {
    const { effects } = sanitizeMix({
      bass: {
        effects: [
          { type: "Auto-pan", amount: 0.9, rate: "¼ note", wave: "square" },
          { type: "Tremolo", amount: 3, rate: "Off", wave: "zigzag" },
          { type: "Filter sweep", amount: 0.4, rate: "toString", wave: "triangle", filterType: "notch", cutoff: 9, resonance: -1, slope: 48 },
        ],
      },
    }).bass;
    expect(effects[0]).toEqual({ type: "Auto-pan", amount: 0.9, rate: "¼ note", wave: "square" });
    expect(effects[1]).toEqual({ ...defaultEffect("Tremolo"), amount: 1 }); // "Off" and a bad wave fall back to the defaults
    expect(effects[2]).toEqual({ ...defaultEffect("Filter sweep"), amount: 0.4, wave: "triangle", cutoff: 1, resonance: 0 });
  });

  it("keeps a chorus or phaser's rate, depth and mix, clamps invalid ones, and gives old ones the sound they had", () => {
    const { effects } = sanitizeMix({
      bass: { effects: [{ type: "Chorus", amount: 0.2, frequency: 3, depth: 0.1 }, { type: "Phaser", frequency: 99, depth: -1 }, { type: "Phaser", amount: 0.4 }] },
    }).bass;
    expect(effects[0]).toEqual({ type: "Chorus", amount: 0.2, frequency: 3, depth: 0.1 });
    expect(effects[1]).toEqual({ ...defaultEffect("Phaser"), frequency: 10, depth: 0 });
    expect(effects[2]).toMatchObject({ amount: 0.4, frequency: 0.4, depth: 0.5 }); // the old fixed 0.4 Hz and 3 octaves
    expect(defaultEffect("Chorus")).toMatchObject({ frequency: 1.5, depth: 0.7 }); // the old fixed values
  });

  it("keeps a Delay's echo, repeat and speed, and clamps invalid ones", () => {
    const { effects } = sanitizeMix({
      bass: { effects: [{ type: "Delay", amount: 0.8, repeat: 0.7, time: 450, rate: "1 bar" }, { type: "Delay", amount: 2, repeat: "x", time: 5 }, { type: "Delay", time: 99999 }] },
    }).bass;
    expect(effects[0]).toEqual({ type: "Delay", amount: 0.8, repeat: 0.7, time: 450 });
    expect(effects[1]).toEqual({ ...defaultEffect("Delay"), amount: 1, time: 20 });
    expect(effects[2]).toEqual({ ...defaultEffect("Delay"), time: 1000 });
  });

  it("leaves LFO settings off the other effects", () => {
    const [fx] = sanitizeMix({ bass: { effects: [{ type: "Chorus", amount: 0.4, rate: "1 bar", wave: "sine", cutoff: 0.5 }] } }).bass.effects;
    expect(fx).toEqual({ ...defaultEffect("Chorus"), amount: 0.4 });
  });

  it("has a default for every effect type, of the right kind", () => {
    for (const type of EFFECT_TYPES) {
      const d = defaultEffect(type);
      expect(d.type).toBe(type);
      expect(Boolean(d.rate)).toBe(isLfoEffect(type));
      expect(Object.keys(sanitizeMix({ bass: { effects: [d] } }).bass.effects[0])).toEqual(Object.keys(d)); // already valid
    }
  });

  it("gives every default strip an empty chain", () => {
    for (const mix of Object.values(DEFAULT_MIX)) expect(mix.effects).toEqual([]);
  });

  it("carries an older mix's tone setting over as the low-pass cutoff", () => {
    const mix = sanitizeMix({ texture: { tone: 0.3 } });
    expect(mix.texture.cutoff).toBe(0.3);
    expect(mix.texture.filterType).toBe("lowpass");
  });
});

describe("sampler voice", () => {
  it("defaults, keeps valid values and fixes invalid ones", () => {
    expect(sanitizeSamplerVoice(undefined)).toEqual(DEFAULT_SAMPLER_VOICE);
    expect(sanitizeSamplerVoice({ sample: "funk", slices: 16, scramble: 0.9, reverse: 0.4, pitch: 0, customId: "", customName: "", bars: 4 })).toEqual({ sample: "funk", slices: 16, scramble: 0.9, reverse: 0.4, pitch: 0, customId: "", customName: "", bars: 4 });
    expect(sanitizeSamplerVoice({ sample: "custom" }).sample).toBe("custom");
    expect(sanitizeSamplerVoice({ sample: "nonsense", slices: 5, scramble: 9, bars: 3 })).toEqual({ ...DEFAULT_SAMPLER_VOICE, scramble: 1 });
    expect(sanitizeSamplerVoice({ pitch: 40 }).pitch).toBe(12);
    expect(sanitizeSamplerVoice({ pitch: -3.4 }).pitch).toBe(-3);
    expect(sanitizeSamplerVoice({ pitch: "up" }).pitch).toBe(0);
    expect(sanitizeSamplerVoice({ sample: "toString" }).sample).toBe(DEFAULT_SAMPLER_VOICE.sample);
  });
});

describe("arpeggiator voice", () => {
  it("defaults to Auto everywhere, keeps valid values and fixes invalid ones", () => {
    expect(sanitizeArpVoice(undefined)).toEqual(DEFAULT_ARP_VOICE);
    expect(sanitizeArpVoice({ pattern: "Down", rate: "1/16 note", span: 3 })).toEqual({ pattern: "Down", rate: "1/16 note", span: 3 });
    expect(sanitizeArpVoice({ pattern: "Sideways", rate: "toString", span: 9 })).toEqual({ pattern: "Auto", rate: "Auto", span: 3 });
    expect(sanitizeArpVoice({ span: 0 }).span).toBe(1);
    expect(sanitizeArpVoice({ span: 1.6 }).span).toBe(2);
  });
});

describe("texture balance", () => {
  it("defaults to equal, keeps valid values and fixes invalid ones", () => {
    expect(DEFAULT_TEXTURE_VOICE.balance).toBe(0.5);
    expect(sanitizeTextureVoice(undefined)).toEqual({ balance: 0.5 });
    expect(sanitizeTextureVoice({ balance: 0.2 })).toEqual({ balance: 0.2 });
    expect(sanitizeTextureVoice({ balance: 4 })).toEqual({ balance: 1 });
    expect(sanitizeTextureVoice({ balance: "x" })).toEqual({ balance: 0.5 });
  });

  it("leaves both at full in the middle, as before, and turns the other down past it", () => {
    expect(textureLevels(0.5)).toEqual({ drone: 1, grains: 1 });
    expect(textureLevels(0)).toEqual({ drone: 1, grains: 0 });
    expect(textureLevels(1)).toEqual({ drone: 0, grains: 1 });
    expect(textureLevels(0.25)).toEqual({ drone: 1, grains: 0.5 });
  });
});

describe("sanitizeMelodyVoice", () => {
  it("defaults, keeps valid values and rejects unknown waveforms", () => {
    expect(sanitizeMelodyVoice(undefined)).toEqual(DEFAULT_MELODY_VOICE);
    expect(sanitizeMelodyVoice({ waveform: "Pulse", octave: -1, envAmount: 0.6, envDecay: 3, attack: 0.5, decay: 0.25, sustain: 0.8, release: -0.25 })).toEqual({
      waveform: "Pulse",
      octave: -1,
      envAmount: 0.6,
      envDecay: 1,
      attack: 0.5,
      decay: 0.25,
      sustain: 0.8,
      release: -0.25,
    });
    expect(sanitizeMelodyVoice({ waveform: "Kazoo" }).waveform).toBe("Auto");
  });

  it("loads gardens saved before the volume envelope existed with Structure's own times", () => {
    const old = sanitizeMelodyVoice({ waveform: "Square", envAmount: 0.2, envDecay: 0.5 });
    expect(old.attack).toBe(0);
    expect(old.decay).toBe(0);
    expect(old.release).toBe(0);
    expect(old.sustain).toBe(0.3); // the level the melody always used
  });

  it("defaults the octave and keeps it a whole number from -2 to +2", () => {
    expect(sanitizeMelodyVoice({ waveform: "Square" }).octave).toBe(0); // gardens saved before it existed
    expect(sanitizeMelodyVoice({ octave: 1 }).octave).toBe(1);
    expect(sanitizeMelodyVoice({ octave: -1.6 }).octave).toBe(-2);
    expect(sanitizeMelodyVoice({ octave: 7 }).octave).toBe(2);
    expect(sanitizeMelodyVoice({ octave: -7 }).octave).toBe(-2);
    expect(sanitizeMelodyVoice({ octave: "high" }).octave).toBe(0);
  });

  it("clamps out-of-range envelope settings", () => {
    const v = sanitizeMelodyVoice({ attack: 9, decay: -9, sustain: 4, release: -9 });
    expect(v.attack).toBe(1);
    expect(v.decay).toBe(-1);
    expect(v.sustain).toBe(1);
    expect(v.release).toBe(-1);
    expect(sanitizeMelodyVoice({ sustain: -2 }).sustain).toBe(0);
  });

  it("loads gardens that used the removed Supersaw waveform as Sawtooth", () => {
    expect(sanitizeMelodyVoice({ waveform: "Supersaw", envAmount: 0.4 })).toMatchObject({ waveform: "Sawtooth", envAmount: 0.4 });
  });
});

describe("melodyEnvelope", () => {
  const none = { attack: 0, decay: 0, sustain: 0.3, release: 0 };

  it("follows Structure, and the original fixed decay and sustain, when the sliders are centred", () => {
    expect(melodyEnvelope(0, none)).toEqual({ attack: 0.25, decay: 0.2, sustain: 0.3, release: 2.5 });
    expect(melodyEnvelope(1, none).attack).toBeCloseTo(0.01);
    expect(melodyEnvelope(1, none).release).toBeCloseTo(0.35);
    expect(melodyEnvelope(1, none).decay).toBe(0.2);
  });

  it("scales attack, decay and release by a quarter to four times", () => {
    const base = melodyEnvelope(1, none);
    const up = melodyEnvelope(1, { ...none, attack: 1, decay: 1, release: 1 });
    expect(up.attack).toBeCloseTo(base.attack * 4);
    expect(up.decay).toBeCloseTo(base.decay * 4);
    const down = melodyEnvelope(1, { ...none, attack: -1, decay: -1, release: -1 });
    expect(down.release).toBeCloseTo(base.release / 4);
    expect(down.decay).toBeCloseTo(base.decay / 4);
  });

  it("passes the sustain level through, from a pluck to full level", () => {
    expect(melodyEnvelope(0.5, { ...none, sustain: 0 }).sustain).toBe(0);
    expect(melodyEnvelope(0.5, { ...none, sustain: 1 }).sustain).toBe(1);
  });

  it("never lets a long release pile up voices or a zero attack click", () => {
    expect(melodyEnvelope(0, { ...none, release: 1 }).release).toBe(RELEASE_LIMITS[1]);
    expect(melodyEnvelope(0, { ...none, attack: 1 }).attack).toBeCloseTo(1); // 0.25 s × 4, inside the 1.5 s guard
    expect(melodyEnvelope(1, { ...none, attack: -1, release: -1 }).attack).toBeGreaterThanOrEqual(ATTACK_LIMITS[0]);
    expect(melodyEnvelope(1, { ...none, decay: -1 }).decay).toBeGreaterThanOrEqual(DECAY_LIMITS[0]);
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

describe("addableInstrument", () => {
  it("names and numbers new instruments by how many of the type there are", () => {
    const one = addableInstrument(DEFAULT_INSTRUMENTS, "melody");
    expect([one.id, one.name, one.type]).toEqual(["melody-2", "Melody 2", "melody"]);
    expect(one.voice).toBeDefined();
    const two = addableInstrument([...DEFAULT_INSTRUMENTS, one], "melody");
    expect([two.id, two.name]).toEqual(["melody-3", "Melody 3"]);
    expect(addableInstrument(DEFAULT_INSTRUMENTS, "bass").voice).toBeUndefined();
  });

  it("never reuses an id or a name, even after removals and renames", () => {
    const list = [
      ...DEFAULT_INSTRUMENTS.filter((i) => i.id !== "melody"), // the first melody was removed
      { ...addableInstrument(DEFAULT_INSTRUMENTS, "melody"), name: "Lead" }, // melody-2, renamed
    ];
    const next = addableInstrument(list, "melody");
    expect(list.some((i) => i.id === next.id)).toBe(false);
    expect(list.some((i) => i.name === next.name)).toBe(false);
    expect(addableInstrument(list.filter((i) => i.type !== "texture"), "texture").id).toBe("texture");
  });

  it("is limited to a modest number of instruments", () => {
    expect(MAX_INSTRUMENTS).toBe(8);
  });
});

describe("load meter", () => {
  // The first import of the audio library can take longer than the default 5 s on a busy machine
  it("calls a low reading comfortable, a high one busy, and a very high one too heavy", { timeout: 30000 }, async () => {
    const { loadLevel } = await import("./loadMeter");
    expect(loadLevel(0.3)).toBe("comfortable");
    expect(loadLevel(0.5)).toBe("comfortable");
    expect(loadLevel(0.75)).toBe("busy");
    expect(loadLevel(1.2)).toBe("busy");
    expect(loadLevel(1.25)).toBe("too heavy");
    expect(loadLevel(2.5)).toBe("too heavy");
  });
});

describe("reverb settings", () => {
  it("default to the sound the garden always had", () => {
    expect(reverbGain(DEFAULT_REVERB.level)).toBeCloseTo(1);
    expect(reverbDecaySeconds(DEFAULT_REVERB.size)).toBeGreaterThan(4);
    expect(reverbDecaySeconds(DEFAULT_REVERB.size)).toBeLessThan(5);
  });

  it("span a useful range", () => {
    expect(reverbGain(1)).toBeCloseTo(4);
    expect(reverbDecaySeconds(0)).toBeCloseTo(1);
    expect(reverbDecaySeconds(1)).toBeCloseTo(12);
  });

  it("are sanitized", () => {
    expect(sanitizeReverb(undefined)).toEqual(DEFAULT_REVERB);
    expect(sanitizeReverb({ size: 9, level: -1, damping: "x" })).toEqual({ size: 1, level: 0, damping: 0 });
  });
});

describe("the old name for Tremolo", () => {
  it("still loads: gardens saved when it was called Volume sweep keep their effect", () => {
    const { effects } = sanitizeChannelMix({ effects: [{ type: "Volume sweep", amount: 0.8, rate: "1 bar", wave: "square" }] }, DEFAULT_MIX.noise);
    expect(effects).toEqual([{ ...defaultEffect("Tremolo"), amount: 0.8, rate: "1 bar", wave: "square" }]);
  });
});
