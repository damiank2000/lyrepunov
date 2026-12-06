import { describe, expect, it } from "vitest";
import { DEFAULT_SNAPSHOT, decodeSnapshot, encodeSnapshot, sanitizeSnapshot, shareUrl, snapshotFromHash } from "./snapshot";
import { loadSaved, storeSaved, type SavedGarden } from "./storage";

const custom = {
  ...DEFAULT_SNAPSHOT,
  sequence: "BBBBBBAAAAAA",
  view: { aMin: 3.4, aMax: 4, bMin: 2.5, bMax: 3.4 },
  listener: { a: 3.71, b: 2.93 },
  chaos: 0.85,
  scale: "Dorian" as const,
  evolve: false,
  mix: {
    ...DEFAULT_SNAPSHOT.mix,
    percussion: { ...DEFAULT_SNAPSHOT.mix.percussion, pan: -0.4, character: "Bitcrusher" as const, amount: 0.8 },
  },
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
    expect(sanitizeSnapshot({ v: 1 })).toEqual(DEFAULT_SNAPSHOT);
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
