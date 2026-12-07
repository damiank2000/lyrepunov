import { describe, expect, it } from "vitest";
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
