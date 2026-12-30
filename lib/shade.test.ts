import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("./db", () => ({ getDb: vi.fn(), schema: { garment: {} } }));
import { shadeOf } from "./shade";

/** A picture made from drawn shapes, standing in for a shop's photo. */
const picture = async (shapes: string, wall = "#f2f2f2") =>
  new Uint8Array(await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="400" height="500"><rect width="400" height="500" fill="${wall}"/>${shapes}</svg>`)).jpeg({ quality: 90 }).toBuffer());
const near = (a: string, b: string) => Math.max(...[1, 3, 5].map((i) => Math.abs(parseInt(a.slice(i, i + 2), 16) - parseInt(b.slice(i, i + 2), 16))));

describe("colours from a shop's picture", () => {
  it("takes the real shade of a plain garment, not the wall behind it", async () => {
    const shade = await shadeOf(await picture('<rect x="90" y="80" width="220" height="340" fill="#5b2f22"/>'), "outer", "plain", "#7b4a2d");
    expect(near(shade!.hex, "#5b2f22")).toBeLessThan(10);
    expect(shade!.accent).toBe("");
  });
  it("sees past what else a model is wearing", async () => {
    const shade = await shadeOf(await picture('<rect x="90" y="60" width="220" height="200" fill="#1f2f55"/><rect x="170" y="60" width="60" height="200" fill="#ffffff"/><rect x="110" y="260" width="180" height="230" fill="#c8b18a"/>'), "bottom", "plain", "#cbb793");
    expect(near(shade!.hex, "#c8b18a")).toBeLessThan(12);
  });
  it("finds both colours of a print, and which is the main one", async () => {
    const lines = Array.from({ length: 12 }, (_, i) => `<rect x="90" y="${80 + i * 28}" width="220" height="8" fill="#33363d"/>`).join("");
    const shade = await shadeOf(await picture(`<rect x="90" y="80" width="220" height="340" fill="#dcd2bb"/>${lines}`), "outer", "checked", "#d9ccb4");
    expect(near(shade!.hex, "#dcd2bb")).toBeLessThan(16);
    expect(near(shade!.accent, "#33363d")).toBeLessThan(40);
  });
  it("keeps the guess when the picture shows something else", async () => {
    expect(await shadeOf(await picture('<rect x="90" y="80" width="220" height="340" fill="#b3202c"/>'), "top", "plain", "#27396b")).toBeNull();
  });
  it("trusts a much lighter shade of the same colour when it fills the picture", async () => {
    const shade = await shadeOf(await picture('<rect x="90" y="80" width="220" height="340" fill="#a8ab92"/>'), "layer", "plain", "#6b7350");
    expect(near(shade!.hex, "#a8ab92")).toBeLessThan(10);
  });
  it("copes with white on white", async () => {
    const shade = await shadeOf(await picture('<rect x="90" y="80" width="220" height="340" fill="#fafafa"/>', "#ffffff"), "top", "plain", "#f6f6f4");
    expect(near(shade!.hex, "#fafafa")).toBeLessThan(8);
  });
});
