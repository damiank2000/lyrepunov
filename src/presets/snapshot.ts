import { DEFAULT_REVERB, instrumentsFromLegacy, sanitizeInstruments, sanitizeReverb, type InstrumentConfig, type ReverbSettings } from "../audio/mix";
import { SCALES, type ScaleName } from "../audio/scales";
import { DEFAULT_VIEW, parseSequence, type Point, type View } from "../engine/lyapunov";

/**
 * Everything that defines a garden: the fractal, where the listener stands and
 * the musical settings, including the instruments and their mixer settings. Master
 * volume and mutes are listening preferences and are deliberately left out.
 *
 * Version 1 had four fixed layers (`mix`, `melodyVoice`); version 2 has a list of
 * instruments. Both load; the first is converted.
 */
export interface Snapshot {
  v: 2;
  sequence: string;
  view: View;
  iterations: number;
  scheme: string;
  listener: Point;
  chaos: number;
  structure: number;
  tempo: number;
  scale: ScaleName;
  root: number;
  evolve: boolean;
  evolveSpeed: number;
  instruments: InstrumentConfig[];
  reverb: ReverbSettings;
}

export const DEFAULT_SNAPSHOT: Snapshot = {
  v: 2,
  sequence: "AB",
  view: DEFAULT_VIEW,
  iterations: 300,
  scheme: "Classic",
  listener: { a: 3.3, b: 3.6 },
  chaos: 0.4,
  structure: 0.5,
  tempo: 96,
  scale: "Minor pentatonic",
  root: 9, // A
  evolve: true,
  evolveSpeed: 0.4,
  // A new session starts with none. (DEFAULT_INSTRUMENTS, the original four, is what a garden saved with no list, or by version 1, loads with.)
  instruments: [],
  reverb: DEFAULT_REVERB,
};

/** The ids of the samples a garden's samplers use. */
export function snapshotSampleIds(s: Snapshot): string[] {
  return s.instruments.flatMap((i) => (i.sampler?.sample === "custom" && i.sampler.customId ? [i.sampler.customId] : []));
}

type Obj = Record<string, unknown>;

const num = (o: Obj, key: string, min: number, max: number, fallback: number) => {
  const v = o[key];
  return typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;
};

/**
 * Validates untrusted data (from storage or a shared link). Missing or invalid
 * fields fall back to defaults; returns null only if it isn't a snapshot at all.
 */
export function sanitizeSnapshot(data: unknown): Snapshot | null {
  if (typeof data !== "object" || data === null || ((data as Obj).v !== 1 && (data as Obj).v !== 2)) return null;
  const o = data as Obj;
  const d = DEFAULT_SNAPSHOT;

  const sequence = typeof o.sequence === "string" && parseSequence(o.sequence) ? o.sequence.toUpperCase() : d.sequence;

  let view = d.view;
  if (typeof o.view === "object" && o.view !== null) {
    const v = o.view as Obj;
    const candidate = {
      aMin: num(v, "aMin", -10, 10, NaN),
      aMax: num(v, "aMax", -10, 10, NaN),
      bMin: num(v, "bMin", -10, 10, NaN),
      bMax: num(v, "bMax", -10, 10, NaN),
    };
    if (candidate.aMin < candidate.aMax && candidate.bMin < candidate.bMax) view = candidate;
  }

  let listener = d.listener;
  if (typeof o.listener === "object" && o.listener !== null) {
    const l = o.listener as Obj;
    listener = {
      a: num(l, "a", view.aMin, view.aMax, (view.aMin + view.aMax) / 2),
      b: num(l, "b", view.bMin, view.bMax, (view.bMin + view.bMax) / 2),
    };
  }

  return {
    v: 2,
    sequence,
    view,
    iterations: Math.round(num(o, "iterations", 50, 1500, d.iterations)),
    scheme: typeof o.scheme === "string" ? o.scheme : d.scheme,
    listener,
    chaos: num(o, "chaos", 0, 1, d.chaos),
    structure: num(o, "structure", 0, 1, d.structure),
    tempo: Math.round(num(o, "tempo", 40, 180, d.tempo)),
    scale: typeof o.scale === "string" && o.scale in SCALES ? (o.scale as ScaleName) : d.scale,
    root: Math.round(num(o, "root", 0, 11, d.root)),
    evolve: typeof o.evolve === "boolean" ? o.evolve : d.evolve,
    evolveSpeed: num(o, "evolveSpeed", 0, 1, d.evolveSpeed),
    // Version 1 (or older still, with no mixer at all) has a mix and a melody voice instead
    instruments: o.v === 2 ? sanitizeInstruments(o.instruments) : instrumentsFromLegacy(o.mix, o.melodyVoice),
    reverb: sanitizeReverb(o.reverb),
  };
}

/** Compact, URL-safe text form for share links. */
export function encodeSnapshot(s: Snapshot): string {
  const bytes = new TextEncoder().encode(JSON.stringify(s));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function decodeSnapshot(text: string): Snapshot | null {
  try {
    const b64 = text.replace(/-/g, "+").replace(/_/g, "/");
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    return sanitizeSnapshot(JSON.parse(new TextDecoder().decode(bytes)));
  } catch {
    return null;
  }
}

const HASH_KEY = "g=";

export function snapshotFromHash(hash: string): Snapshot | null {
  const h = hash.replace(/^#/, "");
  return h.startsWith(HASH_KEY) ? decodeSnapshot(h.slice(HASH_KEY.length)) : null;
}

export function shareUrl(s: Snapshot, location: { origin: string; pathname: string }): string {
  return `${location.origin}${location.pathname}#${HASH_KEY}${encodeSnapshot(s)}`;
}
