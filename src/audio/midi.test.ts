import { describe, expect, it } from "vitest";
import { vlq, writeMidi } from "./midi";

/** Just enough of a MIDI reader to check what writeMidi produced. */
function readMidi(bytes: Uint8Array) {
  let p = 0;
  const str = (n: number) => String.fromCharCode(...bytes.slice(p, (p += n)));
  const u32 = () => ((bytes[p++] << 24) | (bytes[p++] << 16) | (bytes[p++] << 8) | bytes[p++]) >>> 0;
  const u16 = () => (bytes[p++] << 8) | bytes[p++];
  const readVlq = () => {
    let n = 0;
    let b;
    do {
      b = bytes[p++];
      n = (n << 7) | (b & 0x7f);
    } while (b & 0x80);
    return n;
  };

  expect(str(4)).toBe("MThd");
  expect(u32()).toBe(6);
  const format = u16();
  const numTracks = u16();
  const ppq = u16();
  const tracks = [];
  for (let t = 0; t < numTracks; t++) {
    expect(str(4)).toBe("MTrk");
    const end = u32() + p;
    let tick = 0;
    const events: { tick: number; type: string; data: number[] }[] = [];
    while (p < end) {
      tick += readVlq();
      const status = bytes[p++];
      if (status === 0xff) {
        const type = bytes[p++];
        const len = readVlq();
        events.push({ tick, type: `meta${type.toString(16)}`, data: [...bytes.slice(p, (p += len))] });
      } else if ((status & 0xf0) === 0xc0) {
        events.push({ tick, type: `program${status & 0x0f}`, data: [bytes[p++]] });
      } else {
        const kind = (status & 0xf0) === 0x90 ? "on" : "off";
        events.push({ tick, type: `${kind}${status & 0x0f}`, data: [bytes[p++], bytes[p++]] });
      }
    }
    tracks.push(events);
  }
  expect(p).toBe(bytes.length);
  return { format, ppq, tracks };
}

describe("vlq", () => {
  it("encodes variable-length quantities", () => {
    expect(vlq(0)).toEqual([0x00]);
    expect(vlq(0x7f)).toEqual([0x7f]);
    expect(vlq(0x80)).toEqual([0x81, 0x00]);
    expect(vlq(0x3fff)).toEqual([0xff, 0x7f]);
    expect(vlq(0x0fffffff)).toEqual([0xff, 0xff, 0xff, 0x7f]);
  });
});

describe("writeMidi", () => {
  const midi = writeMidi({
    ppq: 192,
    tempos: [
      { tick: 0, bpm: 96 },
      { tick: 768, bpm: 120 },
    ],
    tracks: [
      {
        name: "Bass",
        channel: 1,
        program: 38,
        notes: [
          { tick: 192, duration: 96, pitch: 45, velocity: 100 },
          { tick: 0, duration: 192, pitch: 33, velocity: 200 }, // out of order, velocity clamps
        ],
      },
      { name: "Drums", channel: 9, notes: [{ tick: 0, duration: 0, pitch: 36, velocity: 0 }] },
    ],
  });
  const { format, ppq, tracks } = readMidi(midi);

  it("writes a format 1 file with a conductor track plus one per part", () => {
    expect(format).toBe(1);
    expect(ppq).toBe(192);
    expect(tracks).toHaveLength(3);
  });

  it("writes the tempo map", () => {
    const tempos = tracks[0].filter((e) => e.type === "meta51");
    expect(tempos.map((e) => e.tick)).toEqual([0, 768]);
    const us = (d: number[]) => (d[0] << 16) | (d[1] << 8) | d[2];
    expect(us(tempos[0].data)).toBe(625000); // 96 BPM
    expect(us(tempos[1].data)).toBe(500000); // 120 BPM
  });

  it("writes sorted notes with program, channel and clamped values", () => {
    const bass = tracks[1];
    expect(bass.find((e) => e.type === "program1")?.data).toEqual([38]);
    const notes = bass.filter((e) => e.type === "on1" || e.type === "off1").map((e) => [e.tick, e.type, e.data[0], e.data[1]]);
    expect(notes).toEqual([
      [0, "on1", 33, 127],
      [192, "off1", 33, 0], // note-off before the note-on at the same tick
      [192, "on1", 45, 100],
      [288, "off1", 45, 0],
    ]);
  });

  it("gives zero-length, zero-velocity hits a minimum length and velocity", () => {
    const drums = tracks[2].filter((e) => e.type.startsWith("on") || e.type.startsWith("off"));
    expect(drums.map((e) => [e.tick, e.type, e.data[1]])).toEqual([
      [0, "on9", 1],
      [1, "off9", 0],
    ]);
  });
});
