import { describe, expect, it } from "vitest";
import { cutGarment } from "./cutout";

const W = 120, H = 160;
/** A blue jacket with a red zip, over grey trousers, on somebody else's black coat. */
function scene(jacket = true) {
  const rgba = new Uint8ClampedArray(W * H * 4).fill(255);
  const clothes = new Float32Array(W * H);
  const paint = (x1: number, y1: number, x2: number, y2: number, c: number[], sure = 1) => {
    for (let y = y1; y < y2; y++) for (let x = x1; x < x2; x++) { rgba.set(c, (y * W + x) * 4); clothes[y * W + x] = sure; }
  };
  paint(0, 0, 14, H, [20, 20, 22]);
  if (jacket) paint(20, 20, 100, 135, [40, 80, 170]);
  paint(59, 20, 61, 135, [200, 30, 40]);
  paint(30, 135, 90, H, [150, 150, 150]);
  paint(50, 20, 70, 36, [220, 170, 140], 0); // Neck
  return { rgba, clothes };
}
const at = (cut: { alpha: Uint8ClampedArray }, x: number, y: number) => cut.alpha[y * W + x];

describe("cutting a garment out of a photo", () => {
  it("keeps the jacket and its zip, and drops skin, trousers and the coat behind", () => {
    const { rgba, clothes } = scene();
    const cut = cutGarment(rgba, clothes, W, H, true)!;
    expect(at(cut, 35, 80)).toBe(255);
    expect(at(cut, 85, 80)).toBe(255);
    expect(at(cut, 60, 80)).toBe(255);
    expect(at(cut, 60, 27)).toBe(0);
    expect(at(cut, 60, 152)).toBe(0);
    expect(at(cut, 5, 80)).toBe(0);
    expect(at(cut, 110, 80)).toBe(0);
    expect(cut.box.width).toBeGreaterThan(74);
    expect(cut.box.height).toBeLessThan(125);
  });
  it("gives up rather than keep a scrap", () => {
    const { rgba, clothes } = scene(false);
    expect(cutGarment(rgba, clothes.map(() => 0), W, H, true)).toBeNull();
    expect(cutGarment(rgba, clothes.map((v, i) => (i % W < 14 && i < W * 30 ? v : 0)), W, H, true)).toBeNull();
  });
});
