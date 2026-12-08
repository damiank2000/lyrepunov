import * as Tone from "tone";
import type { Point, Sequence } from "../engine/lyapunov";
import { ChaoticGarden, type GardenSettings } from "./garden";

/**
 * How much of one CPU core this device needs to make the garden's sound, from 0 up. Over 1 means it
 * can't keep up and will likely crackle. It is measured, not estimated: the current garden (as it's
 * playing, so muted instruments don't count) is rendered offline for a few seconds and timed.
 * Offline rendering runs the reverb on the same thread as everything else, which a live browser
 * spreads out, so the figure is a little pessimistic.
 */
export type LoadLevel = "comfortable" | "busy" | "too heavy";

// Rough guides, not hard limits. The offline figure runs high (the reverb is on the same thread), so
// a garden can play cleanly live at a reading above 100%. The first garden, which crackled on an
// older PC, read about 0.9; after the CPU work it read about 0.5.
export const BUSY_FROM = 0.75;
export const TOO_HEAVY_FROM = 1.25;

export function loadLevel(cores: number): LoadLevel {
  return cores >= TOO_HEAVY_FROM ? "too heavy" : cores >= BUSY_FROM ? "busy" : "comfortable";
}

export async function measureLoad(settings: GardenSettings, listener: Point, seq: Sequence, seconds = 3): Promise<number> {
  let builtAt = 0;
  await Tone.Offline(async () => {
    const garden = new ChaoticGarden({ ...settings }, { offline: true });
    garden.setListener(listener, seq);
    await garden.start();
    await garden.ready; // the reverb's impulse response is made asynchronously
    builtAt = performance.now();
  }, seconds, 2);
  return (performance.now() - builtAt) / 1000 / seconds;
}
