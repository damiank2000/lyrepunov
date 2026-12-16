import { describe, expect, it } from "vitest";
import { DEFAULT_INSTRUMENTS, defaultEffect } from "../audio/mix";
import { DEFAULT_SNAPSHOT, decodeSnapshot, encodeSnapshot, sanitizeSnapshot, shareUrl, snapshotFromHash } from "./snapshot";
import { exportSaved, loadSaved, mergeSaved, parseExport, storeSaved, type SavedGarden } from "./storage";

const custom = {
  ...DEFAULT_SNAPSHOT,
  sequence: "BBBBBBAAAAAA",
  view: { aMin: 3.4, aMax: 4, bMin: 2.5, bMax: 3.4 },
  listener: { a: 3.71, b: 2.93 },
  chaos: 0.85,
  scale: "Dorian" as const,
  evolve: false,
  instruments: DEFAULT_INSTRUMENTS.map((i) =>
    i.type === "percussion" ? { ...i, name: "Drums", mix: { ...i.mix, pan: -0.4, effects: [{ type: "Bitcrusher" as const, amount: 0.8 }, { ...defaultEffect("Chorus"), amount: 0.3 }] } } : i,
  ),
};

describe("snapshot encoding", () => {
  it("round-trips through a URL-safe string", () => {
    const text = encodeSnapshot(custom);
    expect(text).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(decodeSnapshot(text)).toEqual(custom);
  });

  it("round-trips through a share URL hash", () => {
    const url = shareUrl(custom, { origin: "https://example.com", pathname: "/lyrepunov/" });
    expect(snapshotFromHash(new URL(url).hash)).toEqual(custom);
  });

  it("returns null for garbage", () => {
    expect(decodeSnapshot("not base64!!")).toBeNull();
    expect(decodeSnapshot(btoa("[1,2,3]"))).toBeNull();
    expect(snapshotFromHash("#other=1")).toBeNull();
  });
});

describe("sanitizeSnapshot", () => {
  it("rejects non-snapshots", () => {
    expect(sanitizeSnapshot(null)).toBeNull();
    expect(sanitizeSnapshot({ sequence: "AB" })).toBeNull(); // no version
  });

  it("fills missing fields with defaults", () => {
    expect(sanitizeSnapshot({ v: 1 })).toEqual({ ...DEFAULT_SNAPSHOT, instruments: DEFAULT_INSTRUMENTS }); // a version 1 garden had the four
  });

  it("clamps or replaces out-of-range and invalid values", () => {
    const s = sanitizeSnapshot({
      v: 1,
      sequence: "ABC",
      view: { aMin: 4, aMax: 2, bMin: 2, bMax: 4 }, // inverted
      listener: { a: 99, b: "x" },
      chaos: 5,
      tempo: 1000,
      scale: "Nope",
      root: -3,
      iterations: 10,
    })!;
    expect(s.sequence).toBe("AB");
    expect(s.view).toEqual(DEFAULT_SNAPSHOT.view);
    expect(s.listener).toEqual({ a: 4, b: 3 });
    expect(s.chaos).toBe(1);
    expect(s.tempo).toBe(180);
    expect(s.scale).toBe(DEFAULT_SNAPSHOT.scale);
    expect(s.root).toBe(0);
    expect(s.iterations).toBe(50);
  });
});

describe("gardens saved before instruments were a list (version 1)", () => {
  const v1 = {
    v: 1,
    sequence: "AB",
    mix: { percussion: { pan: -0.4, character: "Bitcrusher", amount: 0.8 }, texture: { tone: 0.3 } },
    melodyVoice: { waveform: "Supersaw", octave: 1 },
  };

  it("become the four original instruments, keeping their settings", () => {
    const s = sanitizeSnapshot(v1)!;
    expect(s.v).toBe(2);
    expect(s.instruments.map((i) => [i.id, i.type, i.name])).toEqual([
      ["bass", "bass", "Bass"],
      ["melody", "melody", "Melody"],
      ["percussion", "percussion", "Percussion"],
      ["texture", "texture", "Texture"],
    ]);
    const get = (id: string) => s.instruments.find((i) => i.id === id)!;
    expect(get("percussion").mix).toMatchObject({ pan: -0.4, effects: [{ type: "Bitcrusher", amount: 0.8 }] });
    expect(get("texture").mix.cutoff).toBeCloseTo(0.3); // the older "tone" setting still carries over
    expect(get("melody").voice).toMatchObject({ waveform: "Sawtooth", octave: 1 });
    expect(get("bass").voice).toBeUndefined();
  });

  it("load from a version 1 share link", () => {
    const text = btoa(JSON.stringify(v1)).split("+").join("-").split("/").join("_").split("=").join("");
    expect(decodeSnapshot(text)?.instruments).toHaveLength(4);
  });

  it("with no mixer at all get the default instruments", () => {
    expect(sanitizeSnapshot({ v: 1 })!.instruments).toEqual(DEFAULT_INSTRUMENTS);
  });

  it("migrate to the same thing whether saved once or round-tripped again", () => {
    const once = sanitizeSnapshot(v1)!;
    expect(sanitizeSnapshot(JSON.parse(JSON.stringify(once)))).toEqual(once);
  });
});

describe("instrument lists (version 2)", () => {
  const load = (instruments: unknown) => sanitizeSnapshot({ v: 2, instruments })!.instruments;

  it("fall back to the default garden when missing, empty or junk", () => {
    expect(load(undefined)).toEqual(DEFAULT_INSTRUMENTS); // gardens saved before instruments were a list
    expect(load([{ type: "kazoo" }, 7, null])).toEqual(DEFAULT_INSTRUMENTS);
  });

  it("keep a deliberately empty garden empty", () => {
    expect(load([])).toEqual([]);
  });

  it("keep several instruments of one type, with their own names and settings", () => {
    const list = load([
      { id: "a", type: "melody", name: "Lead", voice: { octave: 1 } },
      { id: "b", type: "melody", name: "Pad", voice: { octave: -1, waveform: "Square" } },
    ]);
    expect(list.map((i) => [i.id, i.name])).toEqual([["a", "Lead"], ["b", "Pad"]]);
    expect(list.map((i) => i.voice?.octave)).toEqual([1, -1]);
  });

  it("repair missing or repeated ids and names, and over-long names", () => {
    const list = load([{ type: "bass" }, { id: "bass", type: "bass", name: "  " }, { id: "x", type: "texture", name: "z".repeat(100) }]);
    expect(new Set(list.map((i) => i.id)).size).toBe(3);
    expect(list.map((i) => i.name.length)).toEqual([4, 4, 24]);
  });

  it("default the per-instrument settings, and clamp them", () => {
    const [plain, extreme] = load([{ type: "bass" }, { type: "bass", structure: 9, timing: -9, octave: 7.4 }]);
    expect([plain.structure, plain.timing, plain.octave]).toEqual([0, 0, 0]);
    expect([extreme.structure, extreme.timing, extreme.octave]).toEqual([1, -1, 2]);
  });

  it("load an instrument saved with one effect (before effect chains) as a chain of one", () => {
    const [old, plain] = load([
      { type: "melody", mix: { character: "Phaser", amount: 0.25 } },
      { type: "bass", mix: { character: "None", amount: 0.5 } },
    ]);
    expect(old.mix.effects).toEqual([{ ...defaultEffect("Phaser"), amount: 0.25 }]);
    expect(plain.mix.effects).toEqual([]);
  });

  it("round-trip an effect chain unchanged, in order", () => {
    const chain = [{ type: "Distortion", amount: 0.9 }, defaultEffect("Filter sweep"), { type: "Auto-pan", amount: 0.3, rate: "1/16 note", wave: "triangle" }, { ...defaultEffect("Chorus"), amount: 0.6 }];
    const once = load([{ type: "bass", mix: { effects: chain } }]);
    expect(once[0].mix.effects).toEqual(chain);
    expect(load(JSON.parse(JSON.stringify(once)))).toEqual(once);
  });

  it("give noise instruments a colour and movement, and fix invalid ones", () => {
    const [a, b] = load([{ type: "noise" }, { type: "noise", noise: { color: "Green", movement: 5 } }]);
    expect(a.noise).toEqual({ color: "Brown", movement: 0.5 });
    expect(b.noise).toEqual({ color: "Brown", movement: 1 });
    expect(load([{ type: "noise", noise: { color: "White" } }])[0].noise?.color).toBe("White");
    expect(load([{ type: "bass", noise: { color: "White" } }])[0].noise).toBeUndefined();
  });

  it("start a new session with no instruments, while older gardens keep the four they had", () => {
    expect(DEFAULT_SNAPSHOT.instruments).toEqual([]);
    expect(sanitizeSnapshot({ v: 2 })!.instruments).toEqual(DEFAULT_INSTRUMENTS);
    expect(sanitizeSnapshot({ v: 2, instruments: [] })!.instruments).toEqual([]);
  });

  it("do not put noise in a version 1 garden or the default garden", () => {
    expect(DEFAULT_SNAPSHOT.instruments.some((i) => i.type === "noise")).toBe(false);
    expect(sanitizeSnapshot({ v: 1 })!.instruments.some((i) => i.type === "noise")).toBe(false);
  });

  it("give texture instruments an equal balance, and fix invalid ones", () => {
    const [a, b, c] = load([{ type: "texture" }, { type: "texture", texture: { balance: 0.8 } }, { type: "texture", texture: { balance: 7 } }]);
    expect(a.texture).toEqual({ balance: 0.5 });
    expect(b.texture).toEqual({ balance: 0.8 });
    expect(c.texture).toEqual({ balance: 1 });
    expect(load([{ type: "bass", texture: { balance: 0.8 } }])[0].texture).toBeUndefined();
  });

  it("give arpeggiators their settings, and fix invalid ones", () => {
    const [a, b] = load([{ type: "arpeggiator" }, { type: "arpeggiator", arp: { pattern: "Random", rate: "¼ note", span: 1 } }]);
    expect(a.arp).toEqual({ pattern: "Auto", rate: "Auto", span: 2 });
    expect(b.arp).toEqual({ pattern: "Random", rate: "¼ note", span: 1 });
    expect(load([{ type: "bass", arp: { span: 3 } }])[0].arp).toBeUndefined();
  });

  it("give samplers their settings, and fix invalid ones", () => {
    const [a, b] = load([{ type: "sampler" }, { type: "sampler", sampler: { sample: "house", slices: 4, scramble: 0.2 } }]);
    expect(a.sampler).toEqual({ sample: "boom-bap", slices: 8, scramble: 0.5, reverse: 0, pitch: 0, customId: "", customName: "", bars: 1 });
    expect(b.sampler).toMatchObject({ sample: "house", slices: 4, scramble: 0.2 });
    expect(load([{ type: "bass", sampler: { slices: 4 } }])[0].sampler).toBeUndefined();
  });

  it("give pad instruments a chord setting, and fix invalid ones", () => {
    const [a, b, c] = load([{ type: "pad" }, { type: "pad", pad: { chord: "Cluster" } }, { type: "pad", pad: { chord: "Ninth" } }]);
    expect(a.pad).toEqual({ chord: "Auto" });
    expect(b.pad).toEqual({ chord: "Auto" });
    expect(c.pad?.chord).toBe("Ninth");
    expect(load([{ type: "bass", pad: { chord: "Ninth" } }])[0].pad).toBeUndefined();
    expect(load([{ type: "pad" }])[0].name).toBe("Pad");
  });

  it("do not put a pad in a version 1 garden or the default garden", () => {
    expect(DEFAULT_SNAPSHOT.instruments.some((i) => i.type === "pad")).toBe(false);
    expect(sanitizeSnapshot({ v: 1 })!.instruments.some((i) => i.type === "pad")).toBe(false);
  });

  it("give only melodies a voice, whatever the data says", () => {
    const list = load([{ id: "b", type: "bass", voice: { octave: 2 } }, { id: "m", type: "melody" }]);
    expect(list[0].voice).toBeUndefined();
    expect(list[1].voice).toBeDefined();
  });

  it("do not accept an absurd number of instruments", () => {
    expect(load(Array.from({ length: 500 }, (_, i) => ({ id: String(i), type: "bass" })))).toHaveLength(8);
  });
});

describe("storage", () => {
  const memoryStorage = () => {
    const data = new Map<string, string>();
    return {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => void data.set(k, v),
    } as Storage;
  };

  it("stores and loads saved gardens", () => {
    const storage = memoryStorage();
    const saved: SavedGarden[] = [{ id: "1", name: "Zircon", savedAt: 123, snapshot: custom }];
    expect(storeSaved(saved, storage)).toBe(true);
    expect(loadSaved(storage)).toEqual(saved);
  });

  it("skips corrupt entries and survives corrupt storage", () => {
    const storage = memoryStorage();
    storage.setItem("lyrepunov.saved.v1", JSON.stringify([{ id: "1", snapshot: { v: 1 } }, { id: 2 }, "junk"]));
    expect(loadSaved(storage).map((g) => g.id)).toEqual(["1"]);
    storage.setItem("lyrepunov.saved.v1", "{not json");
    expect(loadSaved(storage)).toEqual([]);
  });

  it("reports failure when the browser refuses to store", () => {
    const full = { setItem: () => { throw new Error("QuotaExceeded"); } } as unknown as Storage;
    expect(storeSaved([], full)).toBe(false);
  });
});

describe("export and import", () => {
  const garden = (id: string, savedAt: number, name = id): SavedGarden => ({ id, name, savedAt, snapshot: custom });

  it("round-trips every garden through an export file", () => {
    const list = [garden("a", 2), garden("b", 1)];
    expect(parseExport(exportSaved(list))).toEqual(list);
  });

  it("accepts a bare list and drops invalid entries", () => {
    expect(parseExport(JSON.stringify([garden("a", 1), { id: "no snapshot" }]))?.map((g) => g.id)).toEqual(["a"]);
  });

  it("rejects files that aren't garden exports", () => {
    expect(parseExport("not json")).toBeNull();
    expect(parseExport(JSON.stringify({ kind: "something-else", gardens: [] }))).toBeNull();
    expect(parseExport(JSON.stringify({ hello: 1 }))).toBeNull();
  });

  it("merges new gardens, skips ones already present, and sorts newest first", () => {
    const existing = [garden("a", 5), garden("b", 1)];
    const incoming = [garden("a", 5, "renamed copy"), garden("c", 3), garden("c", 3)];
    const { list, added, skipped } = mergeSaved(existing, incoming);
    expect(list.map((g) => g.id)).toEqual(["a", "c", "b"]);
    expect(list[0].name).toBe("a"); // the existing garden wins
    expect(added).toBe(1);
    expect(skipped).toBe(2);
  });
});

describe("reverb in gardens", () => {
  it("defaults for gardens saved before it was adjustable, and round-trips", () => {
    expect(sanitizeSnapshot({ v: 2 })!.reverb).toEqual(DEFAULT_SNAPSHOT.reverb);
    const s = { ...DEFAULT_SNAPSHOT, reverb: { size: 0.9, level: 1, damping: 0.4 } };
    expect(decodeSnapshot(encodeSnapshot(s))!.reverb).toEqual(s.reverb);
  });
});
