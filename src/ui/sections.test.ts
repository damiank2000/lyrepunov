import { describe, expect, it } from "vitest";
import { defaultSectionOpen, parseSectionState, sectionId } from "./sections";

describe("section defaults", () => {
  it("open everything but Diagnostics on a computer", () => {
    for (const title of ["Music", "Mixer", "Reverb", "Saved gardens", "Evolution", "Fractal"]) expect(defaultSectionOpen(title, false)).toBe(true);
    expect(defaultSectionOpen("Diagnostics", false)).toBe(false);
  });

  it("open only Music on a phone", () => {
    expect(defaultSectionOpen("Music", true)).toBe(true);
    for (const title of ["Mixer", "Reverb", "Saved gardens", "Evolution", "Fractal", "Diagnostics"]) expect(defaultSectionOpen(title, true)).toBe(false);
  });
});

describe("saved section state", () => {
  it("reads choices back", () => {
    expect(parseSectionState('{"Mixer":false,"Music":true}')).toEqual({ Mixer: false, Music: true });
  });

  it("ignores missing, broken or wrongly shaped data", () => {
    expect(parseSectionState(null)).toEqual({});
    expect(parseSectionState("")).toEqual({});
    expect(parseSectionState("not json")).toEqual({});
    expect(parseSectionState("[true]")).toEqual({});
    expect(parseSectionState('"Mixer"')).toEqual({});
    expect(parseSectionState("null")).toEqual({});
  });

  it("keeps only the booleans", () => {
    expect(parseSectionState('{"Mixer":"yes","Music":1,"Fractal":false}')).toEqual({ Fractal: false });
  });
});

describe("sectionId", () => {
  it("makes a stable element id from the title", () => {
    expect(sectionId("Mixer")).toBe("section-mixer");
    expect(sectionId("Saved gardens")).toBe("section-saved-gardens");
  });
});
