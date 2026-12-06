import * as Tone from "tone";
import type { ChaoticGarden } from "./garden";
import { MidiCapture } from "./midiCapture";
import { encodeWav } from "./wav";

export interface Recording {
  id: number;
  name: string; // file name without extension
  duration: number; // seconds
  blob: Blob; // compressed, as the browser recorded it
  url: string;
  extension: string;
  midi: Blob;
  midiNotes: number;
}

let nextId = 1;

/** Records the garden's master output (via MediaRecorder) and its notes as MIDI. */
export class SessionRecorder {
  private recorder: Tone.Recorder | null = null;
  private midi = new MidiCapture();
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
    await this.recorder.start();
    this.midi.start(garden);
    this.startedAt = performance.now();
  }

  async stop(): Promise<Recording> {
    const recorder = this.recorder!;
    const midiNotes = this.midi.noteCount;
    const midi = this.midi.stop();
    const blob = await recorder.stop();
    this.source?.disconnect(recorder);
    this.source = null;
    const mime = blob.type || recorder.mimeType;
    return {
      id: nextId++,
      name: `chaotic-garden-${timestamp()}`,
      duration: (performance.now() - this.startedAt) / 1000,
      blob,
      url: URL.createObjectURL(blob),
      extension: mime.includes("ogg") ? "ogg" : mime.includes("mp4") ? "m4a" : "webm",
      midi,
      midiNotes,
    };
  }
}

/** Decodes a compressed recording and re-encodes it as WAV. */
export async function toWav(blob: Blob): Promise<Blob> {
  const audio = await Tone.getContext().decodeAudioData(await blob.arrayBuffer());
  const channels = Array.from({ length: audio.numberOfChannels }, (_, c) => audio.getChannelData(c));
  return encodeWav(channels, audio.sampleRate);
}

function timestamp() {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}
