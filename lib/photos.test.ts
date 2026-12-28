import { describe, expect, it } from "vitest";
import { cropArea, readingSize } from "./photos";

describe("photos", () => {
  it("shrinks to a size the reader leaves alone, keeping the shape", () => {
    for (const [w, h] of [[4032, 3024], [3024, 4032], [1170, 2532], [6000, 1000], [3000, 3000], [400, 300]]) {
      const size = readingSize(w, h);
      expect(Math.ceil(size.width / 28) * Math.ceil(size.height / 28)).toBeLessThanOrEqual(1568);
      expect(Math.max(size.width, size.height)).toBeLessThanOrEqual(1568);
      expect(size.width / size.height).toBeCloseTo(w / h, 1);
    }
    expect(readingSize(400, 300)).toEqual({ width: 400, height: 300 });
  });

  it("maps a box back onto the original with a little room, inside the edges", () => {
    const read = { width: 1000, height: 500 };
    const original = { width: 4000, height: 2000 };
    expect(cropArea([100, 100, 300, 200], read, original)).toEqual({ x: 360, y: 380, width: 880, height: 440 });
    expect(cropArea([0, 0, 1000, 500], read, original)).toEqual({ x: 0, y: 0, width: 4000, height: 2000 });
  });

  it("gives up on boxes that make no sense", () => {
    const size = { width: 1000, height: 500 };
    for (const box of [[0, 0, 0, 0], [300, 100, 200, 400], [2000, 2000, 2500, 2500], [NaN, 0, 5, 5]] as const) expect(cropArea([...box], size, size)).toBeNull();
  });
});
