/**
 * Samples the player has loaded for the sampler ("Your sample"). Each is known by an id made from its file's contents, so the
 * same file is always the same sample. Decoded audio lives here in memory for the session; the original file is kept in the
 * browser's own database (see sampleStore.ts), and a garden remembers only the id and name.
 */

export interface CustomSample {
  name: string;
  /** Mono, -1..1. */
  data: Float32Array;
  sampleRate: number;
}

const bank = new Map<string, CustomSample>();
let version = 0;
const listeners = new Set<() => void>();

export const getSample = (id: string): CustomSample | null => bank.get(id) ?? null;
export const sampleBankVersion = () => version;
export function putSample(id: string, sample: CustomSample) {
  bank.set(id, sample);
  version++;
  listeners.forEach((l) => l());
}
export function subscribeSamples(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** The longest sample accepted, in seconds. */
export const MAX_SAMPLE_SECONDS = 30;
/** The biggest file accepted. */
export const MAX_SAMPLE_BYTES = 20 * 1024 * 1024;

/** What a sample id looks like: lower-case hexadecimal. */
export const isSampleId = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f]{16,64}$/.test(v);

/** An id for a file's contents: the first 128 bits of its SHA-256 (or, without the browser's crypto, four FNV-1a sums). */
export async function sampleId(bytes: ArrayBuffer): Promise<string> {
  const hex = (n: number) => (n >>> 0).toString(16).padStart(8, "0");
  const subtle = globalThis.crypto?.subtle;
  if (subtle) {
    const digest = new Uint8Array(await subtle.digest("SHA-256", bytes));
    return Array.from(digest.slice(0, 16), (b) => b.toString(16).padStart(2, "0")).join("");
  }
  const data = new Uint8Array(bytes);
  return [0x811c9dc5, 0x01000193, 0x9e3779b1, 0x85ebca6b]
    .map((seed) => {
      let h = seed;
      for (let i = 0; i < data.length; i++) h = Math.imul(h ^ data[i], 0x01000193);
      return hex(h);
    })
    .join("");
}

/** Bytes as base64 text, for export files. */
export function bytesToBase64(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; i += 0x8000) out += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(out);
}

/** The reverse; null if the text isn't base64. */
export function base64ToBytes(text: string): Uint8Array | null {
  try {
    const bin = atob(text);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  } catch {
    return null;
  }
}

/** Mixes decoded audio down to mono. */
export function toMono(channels: Float32Array[]): Float32Array {
  if (channels.length === 1) return channels[0];
  const out = new Float32Array(channels[0].length);
  for (const c of channels) for (let i = 0; i < out.length; i++) out[i] += c[i] / channels.length;
  return out;
}

/** The number of bars (1, 2 or 4) that makes a loop of this length closest to a usual tempo (about 110 bpm). */
export function guessBars(seconds: number): 1 | 2 | 4 {
  const bpm = (bars: number) => (bars * 4 * 60) / seconds;
  let best: 1 | 2 | 4 = 1;
  for (const bars of [1, 2, 4] as const) if (Math.abs(Math.log(bpm(bars) / 110)) < Math.abs(Math.log(bpm(best) / 110))) best = bars;
  return best;
}
