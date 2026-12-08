import { describe, expect, it } from "vitest";
import { rangeValue } from "./controls";

describe("rangeValue", () => {
  it("maps a position along the track to a value", () => {
    expect(rangeValue(0, 0, 100, 1)).toBe(0);
    expect(rangeValue(1, 0, 100, 1)).toBe(100);
    expect(rangeValue(0.5, -40, 6, 1)).toBe(-17);
  });

  it("keeps the value in range when the pointer goes past either end", () => {
    expect(rangeValue(-2, 0, 1, 0.01)).toBe(0);
    expect(rangeValue(9, 0, 1, 0.01)).toBe(1);
  });

  it("snaps to the step without floating-point noise", () => {
    expect(rangeValue(0.337, 0, 1, 0.01)).toBe(0.34);
    expect(rangeValue(0.3, 0, 1, 0.1)).toBe(0.3);
    expect(rangeValue(0.5, 60, 180, 5)).toBe(120);
  });
});
