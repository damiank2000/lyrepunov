import { describe, expect, it } from "vitest";
import { pcm16Wav } from "./wav";

describe("pcm16Wav", () => {
  it("writes a valid stereo 16-bit header followed by the chunks in order", async () => {
    const chunks = [new Int16Array([0, 16383, 32767]), new Int16Array([-32768, -1, 7])];
    const blob = pcm16Wav(chunks, 2, 48000);
    const view = new DataView(await blob.arrayBuffer());
    const text = (o: number) => String.fromCharCode(...new Uint8Array(view.buffer, o, 4));

    expect(blob.type).toBe("audio/wav");
    expect(blob.size).toBe(44 + 6 * 2);
    expect(text(0)).toBe("RIFF");
    expect(view.getUint32(4, true)).toBe(36 + 12);
    expect(text(8)).toBe("WAVE");
    expect(view.getUint16(20, true)).toBe(1); // PCM
    expect(view.getUint16(22, true)).toBe(2); // channels
    expect(view.getUint32(24, true)).toBe(48000);
    expect(view.getUint32(28, true)).toBe(48000 * 2 * 2); // byte rate
    expect(view.getUint16(32, true)).toBe(4); // block align
    expect(view.getUint16(34, true)).toBe(16);
    expect(view.getUint32(40, true)).toBe(12);

    const samples = Array.from({ length: 6 }, (_, i) => view.getInt16(44 + i * 2, true));
    expect(samples).toEqual([0, 16383, 32767, -32768, -1, 7]);
  });

  it("writes a valid empty file", () => {
    expect(pcm16Wav([], 2, 44100).size).toBe(44);
  });
});
