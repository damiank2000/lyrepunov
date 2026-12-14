import { describe, expect, it } from "vitest";
import { base64ToBytes, bytesToBase64, isSampleId, sampleId } from "./samples";
import { sanitizeSamplerVoice } from "./mix";
import { exportSaved, parseExportSamples } from "../presets/storage";
import { DEFAULT_SNAPSHOT, snapshotSampleIds } from "../presets/snapshot";
import { sanitizeInstruments } from "./mix";

const ID = "0123456789abcdef0123456789abcdef";

describe("sample ids", () => {
  it("are the same for the same contents and differ otherwise", async () => {
    const a = new Uint8Array([1, 2, 3]).buffer;
    expect(await sampleId(a)).toBe(await sampleId(new Uint8Array([1, 2, 3]).buffer));
    expect(await sampleId(a)).not.toBe(await sampleId(new Uint8Array([1, 2, 4]).buffer));
    expect(isSampleId(await sampleId(a))).toBe(true);
  });
  it("only accept hexadecimal text of a sensible length", () => {
    expect(isSampleId(ID)).toBe(true);
    for (const bad of ["", "abc", "ZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZ", 5, null, "a".repeat(80)]) expect(isSampleId(bad)).toBe(false);
  });
});

describe("base64", () => {
  it("round-trips, including large data", () => {
    const big = Uint8Array.from({ length: 200_000 }, (_, i) => (i * 31) % 256);
    expect(base64ToBytes(bytesToBase64(big))).toEqual(big);
    expect(base64ToBytes("not base64!!")).toBeNull();
  });
});

describe("a sampler's own sample", () => {
  it("keeps a valid id and name, and drops a bad id", () => {
    expect(sanitizeSamplerVoice({ sample: "custom", customId: ID, customName: "loop.wav" })).toMatchObject({ customId: ID, customName: "loop.wav" });
    expect(sanitizeSamplerVoice({ sample: "custom", customId: "../etc", customName: 5 })).toMatchObject({ customId: "", customName: "" });
  });
  it("is listed for a garden", () => {
    const instruments = sanitizeInstruments([{ type: "sampler", sampler: { sample: "custom", customId: ID } }, { type: "sampler" }, { type: "sampler", sampler: { sample: "funk", customId: ID } }]);
    expect(snapshotSampleIds({ ...DEFAULT_SNAPSHOT, instruments })).toEqual([ID]);
  });
});

describe("export files with samples", () => {
  it("carry the files and read them back", () => {
    const bytes = new Uint8Array([9, 8, 7, 6]);
    const text = exportSaved([], 0, [{ id: ID, name: "loop.wav", type: "audio/wav", bytes }]);
    expect(parseExportSamples(text)).toEqual([{ id: ID, name: "loop.wav", type: "audio/wav", bytes }]);
  });
  it("have no samples key when there are none, and old files read as having none", () => {
    expect(JSON.parse(exportSaved([], 0))).not.toHaveProperty("samples");
    expect(parseExportSamples(exportSaved([], 0))).toEqual([]);
    expect(parseExportSamples("not json")).toEqual([]);
    expect(parseExportSamples("[]")).toEqual([]);
  });
  it("skip entries that are invalid", () => {
    const text = JSON.stringify({ kind: "x", samples: { bad: { data: "AAAA" }, [ID]: { data: 5 }, ["f".repeat(32)]: { data: "AQID" } } });
    expect(parseExportSamples(text).map((s) => s.id)).toEqual(["f".repeat(32)]);
  });
});
