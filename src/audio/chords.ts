import type { PadChord } from "./mix";
import { degreeToMidi } from "./scales";

// The window the chord is voiced in (MIDI notes, E3 to E5 for Octave 0): low enough to sit behind a
// melody. Every tone is folded into it, so chords on neighbouring roots are voiced close together
// and the voices move by small steps when the chord changes
const LOW = 52;
const HIGH = 76;

/** The chord's tones as scale degrees above its root. More of them as the garden gets more chaotic. */
function chordDegrees(chord: PadChord, chaosAmount: number): number[] {
  const kind = chord === "Auto" ? (chaosAmount > 0.7 ? "Ninth" : chaosAmount > 0.35 ? "Seventh" : "Triad") : chord;
  switch (kind) {
    case "Open":
      return [0, 4];
    case "Triad":
      return [0, 2, 4];
    case "Seventh":
      return [0, 2, 4, 6];
    default:
      return [0, 2, 4, 6, 8];
  }
}

/**
 * The MIDI notes of a chord on `chordRoot` (a scale degree), voiced in a fixed window, lowest first.
 * `octave` shifts the whole window. "Open" is the root, the fifth and the root again an octave below.
 */
export function padNotes(chordRoot: number, chord: PadChord, chaosAmount: number, scale: readonly number[], root: number, octave: number): number[] {
  const shift = 12 * octave;
  const notes = new Set<number>();
  for (const d of chordDegrees(chord, chaosAmount)) {
    let n = degreeToMidi(chordRoot + d, scale, root, 3) + shift;
    while (n > HIGH + shift) n -= 12;
    while (n < LOW + shift) n += 12;
    notes.add(n);
    if (d === 0 && chord === "Open") notes.add(n - 12); // the root again below, for a wide, hollow sound
  }
  return [...notes].sort((a, b) => a - b);
}
