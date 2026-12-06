/** Per-layer mixer settings. Pure data, shared by the audio engine, UI and saved gardens. */

export type Layer = "bass" | "melody" | "percussion" | "texture";
export const LAYERS: Layer[] = ["bass", "melody", "percussion", "texture"];

export const CHARACTERS = ["None", "Chorus", "Phaser", "Distortion", "Bitcrusher", "Auto-filter"] as const;
export type Character = (typeof CHARACTERS)[number];

export interface ChannelMix {
  volume: number; // dB, relative to the level Structure sets
  pan: number; // -1 (left) .. 1 (right)
  reverb: number; // send, 0..1
  delay: number; // send, 0..1
  tone: number; // low-pass filter: 0 dark .. 1 fully open
  character: Character;
  amount: number; // 0..1
}

export type Mix = Record<Layer, ChannelMix>;

export const VOLUME_RANGE = [-24, 6] as const;

const flat: ChannelMix = { volume: 0, pan: 0, reverb: 0, delay: 0, tone: 1, character: "None", amount: 0.5 };

export const DEFAULT_MIX: Mix = {
  bass: { ...flat, reverb: 0.05 },
  melody: { ...flat, reverb: 0.45, delay: 0.3 },
  percussion: { ...flat, reverb: 0.12 },
  texture: { ...flat, reverb: 0.8, delay: 0.15 },
};

/** Low-pass cutoff in Hz for a tone setting, on an exponential scale (80 Hz .. 20 kHz). */
export function toneToFrequency(tone: number): number {
  return 80 * Math.pow(20000 / 80, Math.min(1, Math.max(0, tone)));
}

const num = (v: unknown, min: number, max: number, fallback: number) =>
  typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;

/** Validates untrusted mix data; anything missing or invalid falls back to the default. */
export function sanitizeMix(data: unknown): Mix {
  const o = (typeof data === "object" && data !== null ? data : {}) as Record<string, unknown>;
  const mix = {} as Mix;
  for (const layer of LAYERS) {
    const d = DEFAULT_MIX[layer];
    const c = (typeof o[layer] === "object" && o[layer] !== null ? o[layer] : {}) as Record<string, unknown>;
    mix[layer] = {
      volume: num(c.volume, VOLUME_RANGE[0], VOLUME_RANGE[1], d.volume),
      pan: num(c.pan, -1, 1, d.pan),
      reverb: num(c.reverb, 0, 1, d.reverb),
      delay: num(c.delay, 0, 1, d.delay),
      tone: num(c.tone, 0, 1, d.tone),
      character: CHARACTERS.includes(c.character as Character) ? (c.character as Character) : d.character,
      amount: num(c.amount, 0, 1, d.amount),
    };
  }
  return mix;
}
