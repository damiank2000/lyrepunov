import * as Tone from "tone";
import type { ChaoticGarden } from "./garden";
import { MidiCapture } from "./midiCapture";
import { PcmCapture } from "./pcmCapture";

export interface Recording {
  id: number;
  name: string; // file name without extension
  duration: number; // seconds
  blob: Blob; // compressed, as the browser recorded it (for the player and small downloads)
  wav: Blob; // uncompressed, captured directly from the output
  url: string;
  extension: string;
  midi: Blob;
  midiNotes: number;
}

let nextId = 1;

/**
 * Records the garden's output three ways at once: uncompressed for WAV, compressed
 * (via MediaRecorder) for playback and small downloads, and its notes as MIDI.
 */
export class SessionRecorder {
  private recorder: Tone.Recorder | null = null;
  private midi = new MidiCapture();
  private pcm = new PcmCapture();
  private source: Tone.ToneAudioNode | null = null;
  private startedAt = 0;

  static get supported() {
    return Tone.Recorder.supported;
  }

  get recording() {
    return this.recorder?.state === "started";
  }

  async start(garden: ChaoticGarden) {
    const source = garden.output!;
    this.recorder ??= new Tone.Recorder();
    this.source = source;
    source.connect(this.recorder);
    await this.pcm.start(source);
    await this.recorder.start();
    this.midi.start(garden);
    this.startedAt = performance.now();
  }

  async stop(): Promise<Recording> {
    const recorder = this.recorder!;
    const midiNotes = this.midi.noteCount;
    const midi = this.midi.stop();
    const [blob, wav] = await Promise.all([recorder.stop(), this.pcm.stop()]);
    this.source?.disconnect(recorder);
    this.source = null;
    const mime = blob.type || recorder.mimeType;
    return {
      id: nextId++,
      name: `chaotic-garden-${timestamp()}`,
      duration: (performance.now() - this.startedAt) / 1000,
      blob,
      wav,
      url: URL.createObjectURL(blob),
      extension: mime.includes("ogg") ? "ogg" : mime.includes("mp4") ? "m4a" : "webm",
      midi,
      midiNotes,
    };
  }
}

function timestamp() {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}
