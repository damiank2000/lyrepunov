/** A minimal Standard MIDI File (format 1) writer. */

export interface MidiNote {
  tick: number;
  duration: number; // ticks
  pitch: number; // 0..127
  velocity: number; // 1..127
}

export interface MidiTrack {
  name: string;
  channel: number; // 0..15 (9 is General MIDI drums)
  program?: number; // General MIDI program, 0-based
  notes: MidiNote[];
}

export interface MidiSong {
  ppq: number; // ticks per quarter note
  tempos: { tick: number; bpm: number }[];
  tracks: MidiTrack[];
}

/** Variable-length quantity, as used for MIDI delta times. */
export function vlq(n: number): number[] {
  n = Math.max(0, Math.round(n));
  const bytes = [n & 0x7f];
  while ((n >>= 7) > 0) bytes.unshift((n & 0x7f) | 0x80);
  return bytes;
}

const text = (s: string) => [...new TextEncoder().encode(s)];
const u32 = (n: number) => [(n >>> 24) & 0xff, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff];
const u16 = (n: number) => [(n >>> 8) & 0xff, n & 0xff];

interface Event {
  tick: number;
  order: number; // at equal ticks: meta first, then note-offs, then note-ons
  bytes: number[];
}

function chunk(events: Event[]): number[] {
  events.sort((a, b) => a.tick - b.tick || a.order - b.order);
  const data: number[] = [];
  let last = 0;
  for (const e of events) {
    data.push(...vlq(e.tick - last), ...e.bytes);
    last = e.tick;
  }
  data.push(0x00, 0xff, 0x2f, 0x00); // end of track
  return [...text("MTrk"), ...u32(data.length), ...data];
}

const meta = (type: number, payload: number[]) => [0xff, type, ...vlq(payload.length), ...payload];

export function writeMidi(song: MidiSong): Uint8Array {
  const clamp7 = (v: number) => Math.max(0, Math.min(127, Math.round(v)));

  // Track 0: tempo map and time signature
  const tempos = song.tempos.length ? song.tempos : [{ tick: 0, bpm: 120 }];
  const conductor: Event[] = [
    { tick: 0, order: 0, bytes: meta(0x03, text("Chaotic Garden")) },
    { tick: 0, order: 0, bytes: meta(0x58, [4, 2, 24, 8]) }, // 4/4
    ...tempos.map((t) => {
      const usPerQuarter = Math.round(60_000_000 / t.bpm);
      return { tick: Math.round(t.tick), order: 0, bytes: meta(0x51, [(usPerQuarter >> 16) & 0xff, (usPerQuarter >> 8) & 0xff, usPerQuarter & 0xff]) };
    }),
  ];

  const trackChunks = song.tracks.map((track) => {
    const ch = track.channel & 0x0f;
    const events: Event[] = [{ tick: 0, order: 0, bytes: meta(0x03, text(track.name)) }];
    if (track.program !== undefined) events.push({ tick: 0, order: 0, bytes: [0xc0 | ch, clamp7(track.program)] });
    for (const n of track.notes) {
      const start = Math.max(0, Math.round(n.tick));
      const end = start + Math.max(1, Math.round(n.duration));
      const pitch = clamp7(n.pitch);
      events.push({ tick: start, order: 2, bytes: [0x90 | ch, pitch, Math.max(1, clamp7(n.velocity))] });
      events.push({ tick: end, order: 1, bytes: [0x80 | ch, pitch, 0] });
    }
    return chunk(events);
  });

  const header = [...text("MThd"), ...u32(6), ...u16(1), ...u16(1 + song.tracks.length), ...u16(song.ppq)];
  return new Uint8Array([...header, ...chunk(conductor), ...trackChunks.flat()]);
}
