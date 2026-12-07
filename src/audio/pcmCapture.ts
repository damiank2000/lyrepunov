import * as Tone from "tone";
import { pcm16Wav } from "./wav";

/**
 * Runs on the audio thread: converts each block of the input to interleaved
 * 16-bit stereo and posts it back in ~85 ms batches. On "stop" it flushes what's
 * left and replies "done", so every sample arrives before the reply.
 */
const PROCESSOR = /* js */ `
const BATCH_FRAMES = 4096;
const SILENCE = new Float32Array(128); // one render quantum
class PcmCapture extends AudioWorkletProcessor {
  constructor() {
    super();
    this.buffer = new Int16Array(BATCH_FRAMES * 2);
    this.frames = 0;
    this.running = true;
    this.port.onmessage = (e) => {
      if (e.data !== "stop") return;
      this.flush();
      this.running = false;
      this.port.postMessage("done");
    };
  }
  flush() {
    if (!this.frames) return;
    const out = this.buffer.slice(0, this.frames * 2);
    this.port.postMessage(out, [out.buffer]);
    this.frames = 0;
  }
  process(inputs) {
    if (!this.running) return false;
    const input = inputs[0];
    // A silent or idle source arrives as no channels at all; it still takes time,
    // so record it as silence rather than skipping it
    const left = input[0] || SILENCE;
    const right = input[1] || left;
    for (let i = 0; i < left.length; i++) {
      const l = Math.max(-1, Math.min(1, left[i]));
      const r = Math.max(-1, Math.min(1, right[i]));
      this.buffer[this.frames * 2] = l < 0 ? l * 0x8000 : l * 0x7fff;
      this.buffer[this.frames * 2 + 1] = r < 0 ? r * 0x8000 : r * 0x7fff;
      if (++this.frames === BATCH_FRAMES) this.flush();
    }
    return true;
  }
}
registerProcessor("pcm-capture", PcmCapture);
`;

let moduleLoaded: Promise<void> | null = null;

/**
 * Captures exactly what a node outputs as uncompressed 16-bit stereo, for WAV.
 * Unlike the browser's MediaRecorder, nothing is compressed, so a WAV made from
 * it is sample-exact.
 */
export class PcmCapture {
  private node: AudioWorkletNode | null = null;
  private source: Tone.ToneAudioNode | null = null;
  private chunks: Int16Array[] = [];

  async start(source: Tone.ToneAudioNode) {
    const context = Tone.getContext();
    moduleLoaded ??= context.addAudioWorkletModule(URL.createObjectURL(new Blob([PROCESSOR], { type: "text/javascript" })));
    await moduleLoaded;
    this.chunks = [];
    const node = context.createAudioWorkletNode("pcm-capture", {
      numberOfInputs: 1,
      numberOfOutputs: 0,
      channelCount: 2,
      channelCountMode: "explicit", // always stereo, whatever the source
    });
    node.port.onmessage = (e) => {
      if (e.data instanceof Int16Array) this.chunks.push(e.data);
    };
    Tone.connect(source, node);
    this.node = node;
    this.source = source;
  }

  /** Stops capturing and returns the WAV file. */
  async stop(): Promise<Blob> {
    const node = this.node!;
    await new Promise<void>((resolve) => {
      const onChunk = node.port.onmessage!;
      node.port.onmessage = (e) => (e.data === "done" ? resolve() : onChunk.call(node.port, e));
      node.port.postMessage("stop");
    });
    this.source?.disconnect(node);
    this.node = this.source = null;
    const wav = pcm16Wav(this.chunks, 2, Tone.getContext().sampleRate);
    this.chunks = [];
    return wav;
  }
}
