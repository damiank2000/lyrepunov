import * as Tone from "tone";
import type { ChaoticGarden, NoteEvent, Part } from "./garden";
import { writeMidi, type MidiNote } from "./midi";

// One MIDI track per part, with General MIDI instruments (programs are 0-based)
const TRACKS: { part: Part; name: string; channel: number; program?: number }[] = [
  { part: "bass", name: "Bass", channel: 0, program: 38 }, // Synth Bass 1
  { part: "melody", name: "Melody", channel: 1, program: 80 }, // Lead 1 (square)
  { part: "drums", name: "Percussion", channel: 9 }, // GM drum channel
  { part: "drone", name: "Drone", channel: 2, program: 89 }, // Pad 2 (warm)
  { part: "grains", name: "Grains", channel: 3, program: 98 }, // FX 3 (crystal)
];

/**
 * Captures the garden's notes as MIDI. Positions come from the transport's
 * beat clock, so notes land on the grid in a DAW even across tempo changes.
 */
export class MidiCapture {
  private notes = new Map<Part, MidiNote[]>();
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
    garden.onNote = (e) => this.add(e);
  }

  get noteCount() {
    let n = 0;
    for (const list of this.notes.values()) n += list.length;
    return n;
  }

  /** Stops capturing and returns the .mid file. */
  stop(): Blob {
    if (this.garden) this.garden.onNote = null;
    this.garden = null;
    const transport = Tone.getTransport();
    const bytes = writeMidi({
      ppq: transport.PPQ,
      tempos: this.tempos,
      tracks: TRACKS.filter((t) => this.notes.get(t.part)?.length).map((t) => ({ ...t, notes: this.notes.get(t.part)! })),
    });
    return new Blob([bytes], { type: "audio/midi" });
  }

  private add(e: NoteEvent) {
    const transport = Tone.getTransport();
    const startTicks = transport.getTicksAtTime(e.time);
    const tick = Math.max(0, startTicks - this.originTick);
    const duration = transport.getTicksAtTime(e.time + e.duration) - startTicks;
    if (e.bpm !== this.tempos[this.tempos.length - 1].bpm) this.tempos.push({ tick, bpm: e.bpm });
    let list = this.notes.get(e.part);
    if (!list) this.notes.set(e.part, (list = []));
    list.push({ tick, duration, pitch: e.pitch, velocity: e.velocity * 127 });
  }
}
