/** Scale intervals in semitones from the root. */
export const SCALES = {
  "Minor pentatonic": [0, 3, 5, 7, 10],
  "Major pentatonic": [0, 2, 4, 7, 9],
  Dorian: [0, 2, 3, 5, 7, 9, 10],
  "Natural minor": [0, 2, 3, 5, 7, 8, 10],
  Major: [0, 2, 4, 5, 7, 9, 11],
  Lydian: [0, 2, 4, 6, 7, 9, 11],
  Hirajoshi: [0, 2, 3, 7, 8],
  "Whole tone": [0, 2, 4, 6, 8, 10],
} satisfies Record<string, number[]>;

export type ScaleName = keyof typeof SCALES;

export const NOTE_NAMES = ["C", "C♯", "D", "E♭", "E", "F", "F♯", "G", "A♭", "A", "B♭", "B"];

/** MIDI note for a scale degree; degrees beyond the scale wrap into higher octaves. */
export function degreeToMidi(degree: number, scale: readonly number[], root: number, octave: number): number {
  const len = scale.length;
  const oct = Math.floor(degree / len);
  const idx = ((degree % len) + len) % len;
  return 12 * (octave + 1 + oct) + root + scale[idx];
}

/** The melody's home octave; the voice's octave setting shifts it. */
export const MELODY_BASE_OCTAVE = 4;
/**
 * The highest note the melody plays (C8). The melody spans three octaves above its base, so a high octave
 * setting would otherwise pass MIDI's limit of 127 and the top of what the speakers and sample rate can
 * reproduce; notes above this fold down an octave instead.
 */
export const MELODY_CEILING = 108;

/** MIDI note for a melody scale degree, shifted by `octaveShift` octaves and kept at or below the ceiling. */
export function melodyMidi(degree: number, scale: readonly number[], root: number, octaveShift: number): number {
  let note = degreeToMidi(degree, scale, root, MELODY_BASE_OCTAVE + octaveShift);
  while (note > MELODY_CEILING) note -= 12;
  return note;
}
