import { describe, expect, it } from "vitest";
import { SCALES } from "./scales";
import { padNotes } from "./chords";

const major = SCALES.Major;
const names = ["C", "C♯", "D", "E♭", "E", "F", "F♯", "G", "A♭", "A", "B♭", "B"];
const pitchClasses = (notes: number[]) => notes.map((n) => names[n % 12]);

describe("padNotes", () => {
  it("builds a triad on the root degree, in the middle of the keyboard", () => {
    const notes = padNotes(0, "Triad", 0, major, 0, 0);
    expect(pitchClasses(notes).sort()).toEqual(["C", "E", "G"]);
    expect(notes.every((n) => n >= 52 && n <= 76)).toBe(true);
    expect(notes).toEqual([...notes].sort((a, b) => a - b));
  });

  it("follows the chord's root degree", () => {
    expect(pitchClasses(padNotes(3, "Triad", 0, major, 0, 0)).sort()).toEqual(["A", "C", "F"]); // F major
  });

  it("adds sevenths and ninths as chaos rises when set to Auto", () => {
    expect(padNotes(0, "Auto", 0.1, major, 0, 0)).toHaveLength(3);
    expect(padNotes(0, "Auto", 0.5, major, 0, 0)).toHaveLength(4);
    expect(padNotes(0, "Auto", 0.9, major, 0, 0)).toHaveLength(5);
    expect(padNotes(0, "Seventh", 0, major, 0, 0)).toHaveLength(4); // a fixed choice ignores chaos
  });

  it("voices an open chord as the root, its fifth and the root an octave below", () => {
    const notes = padNotes(0, "Open", 0, major, 0, 0);
    expect(notes.map((n) => n % 12)).toEqual([0, 7, 0]);
    expect(notes[2] - notes[0]).toBe(12);
  });

  it("shifts by whole octaves, and by the key", () => {
    const base = padNotes(0, "Triad", 0, major, 0, 0);
    expect(padNotes(0, "Triad", 0, major, 0, 1)).toEqual(base.map((n) => n + 12));
    expect(padNotes(0, "Triad", 0, major, 0, -1)).toEqual(base.map((n) => n - 12));
    expect(pitchClasses(padNotes(0, "Triad", 0, major, 2, 0)).sort()).toEqual(["A", "D", "F♯"]); // D major
  });

  it("keeps neighbouring chords close together", () => {
    for (let d = 0; d < major.length - 1; d++) {
      const a = padNotes(d, "Triad", 0, major, 0, 0);
      const b = padNotes(d + 1, "Triad", 0, major, 0, 0);
      expect(Math.abs(a[1] - b[1])).toBeLessThan(10);
    }
  });

  it("never plays the same pitch twice, even on small scales", () => {
    for (const scale of Object.values(SCALES)) {
      for (let d = 0; d < scale.length; d++) {
        const notes = padNotes(d, "Ninth", 1, scale, 0, 0);
        expect(new Set(notes).size).toBe(notes.length);
      }
    }
  });
});
