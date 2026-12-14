import * as Tone from "tone";
import { getSample, isSampleId, MAX_SAMPLE_SECONDS, putSample, toMono, type CustomSample } from "./samples";
import { readSample } from "./sampleStore";

/** Decodes an audio file's bytes (which are left intact) to a mono sample. Throws an Error starting "That" if it's unusable. */
export async function decodeSample(bytes: ArrayBuffer, name: string): Promise<{ sample: CustomSample; seconds: number }> {
  let decoded: AudioBuffer;
  try {
    decoded = await Tone.getContext().decodeAudioData(bytes.slice(0)); // (decoding hands the buffer over, so a copy)
  } catch {
    throw new Error("That file couldn't be read as audio.");
  }
  if (decoded.duration > MAX_SAMPLE_SECONDS) throw new Error(`That sample is too long (${MAX_SAMPLE_SECONDS} seconds at most).`);
  const channels = Array.from({ length: decoded.numberOfChannels }, (_, c) => decoded.getChannelData(c));
  return { sample: { name, data: toMono(channels), sampleRate: decoded.sampleRate }, seconds: decoded.duration };
}

/** Brings any of these samples that this browser has kept (and aren't loaded yet) back into memory. */
export async function restoreSamples(ids: string[]): Promise<void> {
  for (const id of new Set(ids)) {
    if (!isSampleId(id) || getSample(id)) continue;
    const stored = await readSample(id);
    if (!stored) continue;
    try {
      putSample(id, (await decodeSample(stored.bytes, stored.name)).sample);
    } catch {
      /* unusable: the garden plays its fallback break */
    }
  }
}
