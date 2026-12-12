import * as Tone from "tone";
import type { ChaoticGarden, NoteEvent, Part } from "./garden";
import { writeMidi, type MidiNote } from "./midi";

// General MIDI programs (0-based) for each part; drums use the drum channel and no program
const PROGRAMS: Record<Part, number | undefined> = {
  bass: 38, // Synth Bass 1
  melody: 80, // Lead 1 (square)
  drums: undefined,
  drone: 89, // Pad 2 (warm)
  grains: 98, // FX 3 (crystal)
  pad: 88, // Pad 1 (new age)
  arp: 81, // Lead 2 (sawtooth)
};
const PART_NAMES: Record<Part, string> = { bass: "", melody: "", drums: "", drone: " drone", grains: " grains", pad: "", arp: "" };
const DRUM_CHANNEL = 9;
const PITCHED_CHANNELS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 10, 11, 12, 13, 14, 15];

/**
 * Captures the garden's notes as MIDI. Positions come from the transport's
 * beat clock, so notes land on the grid in a DAW even across tempo changes.
 */
export class MidiCapture {
  /** Notes by instrument id and part, in the order each first played. */
  private notes = new Map<string, { instrument: string; part: Part; notes: MidiNote[] }>();
  private names = new Map<string, string>();
  private tempos: { tick: number; bpm: number }[] = [];
  private originTick = 0;
  private garden: ChaoticGarden | null = null;

  start(garden: ChaoticGarden) {
    const transport = Tone.getTransport();
    // Start the file at the bar containing this moment, so bars line up in a DAW
    const ticksPerBar = transport.PPQ * 4;
    this.originTick = Math.floor(transport.getTicksAtTime(Tone.now()) / ticksPerBar) * ticksPerBar;
    this.notes.clear();
    this.tempos = [{ tick: 0, bpm: garden.tempo }];
    this.garden = garden;
    this.names = new Map(garden.instrumentNames);
    garden.onNote = (e) => this.add(e);
  }

  get noteCount() {
    let n = 0;
    for (const t of this.notes.values()) n += t.notes.length;
    return n;
  }

  /** Stops capturing and returns the .mid file. */
  stop(): Blob {
    if (this.garden) this.garden.onNote = null;
    this.garden = null;
    const transport = Tone.getTransport();
    // One track per instrument part (a texture has a drone and grains). Drums share the drum
    // channel; the rest take the other 15 in turn, sharing once there are more than that.
    let next = 0;
    const tracks = [...this.notes.values()].map((t) => {
      const channel = t.part === "drums" ? DRUM_CHANNEL : PITCHED_CHANNELS[next++ % PITCHED_CHANNELS.length];
      const name = (this.names.get(t.instrument) ?? t.instrument) + PART_NAMES[t.part];
      return { name, channel, program: PROGRAMS[t.part], notes: t.notes };
    });
    const bytes = writeMidi({ ppq: transport.PPQ, tempos: this.tempos, tracks });
    return new Blob([bytes], { type: "audio/midi" });
  }

  private add(e: NoteEvent) {
    const transport = Tone.getTransport();
    const startTicks = transport.getTicksAtTime(e.time);
    const tick = Math.max(0, startTicks - this.originTick);
    const duration = transport.getTicksAtTime(e.time + e.duration) - startTicks;
    if (e.bpm !== this.tempos[this.tempos.length - 1].bpm) this.tempos.push({ tick, bpm: e.bpm });
    const key = `${e.instrument}/${e.part}`;
    let track = this.notes.get(key);
    if (!track) this.notes.set(key, (track = { instrument: e.instrument, part: e.part, notes: [] }));
    if (!this.names.has(e.instrument)) this.names.set(e.instrument, this.garden?.instrumentNames.get(e.instrument) ?? e.instrument);
    track.notes.push({ tick, duration, pitch: e.pitch, velocity: e.velocity * 127 });
  }
}
