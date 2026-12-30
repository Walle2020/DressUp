import { describe, expect, it } from "vitest";
import { skinFrom } from "../tint";
import { KINDS, type Color, type Kind } from "../wardrobe";
import { aboutClothes, aboutGaps, aboutOutfit, aboutPiece, rotate, spoken } from "./remarks";

const piece = (id: string, name: string, kind: Kind, color: Color) => ({ id, name, kind, color, warmth: KINDS[kind].warmth, formality: KINDS[kind].formality, waterproof: false });
const sweater = piece("a", "Navy merino sweater", "sweater", "navy"), jeans = piece("b", "Dark jeans", "jeans", "denim"), shirt = piece("c", "White Oxford shirt", "shirt", "white");
const all = [sweater, jeans, shirt];
const day = "2026-12-30";
const says = (r: { says: string }[]) => r.map((x) => x.says).join(" | ");

describe("what Hue says", () => {
  it("claims nothing about wearing before there is a diary", () => {
    expect(aboutClothes(all, [], day)).toEqual([]);
  });
  it("notices what is resting, unseen and loved", () => {
    const diary = [{ day: "2026-11-20", garmentIds: ["b"] }, ...["2026-12-26", "2026-12-27", "2026-12-28"].map((d) => ({ day: d, garmentIds: ["a"] }))];
    const said = says(aboutClothes(all, diary, day));
    expect(said).toContain("Your dark jeans haven't been out in 40 days.");
    expect(said).toContain("I haven't seen you in your white Oxford shirt yet.");
    expect(said).toContain("Your navy merino sweater is your favorite so far, worn 3 times.");
  });
  it("counts colors and shoes truthfully", () => {
    const many = [...Array.from({ length: 7 }, (_, i) => piece(`t${i}`, "Navy T-shirt", "tshirt", "navy")), piece("s", "Brown boots", "boots", "brown")];
    const said = says(aboutClothes(many, [], day));
    expect(said).toContain("7 of your 8 pieces are navy.");
    expect(said).toContain("7 tops and 1 pair of shoes.");
  });
  it("names the two pieces that show, and needs two", () => {
    expect(aboutOutfit(all)?.says).toContain("your navy merino sweater with your white Oxford shirt");
    expect(aboutOutfit([jeans])).toBeNull();
    expect(aboutOutfit(all, piece("d", "Camel wool coat", "coat", "beige"))?.says).toMatch(/Outside, your camel wool coat goes on top\.$/);
  });
  it("shortens names nobody would say aloud", () => {
    expect(spoken({ ...sweater, name: "Mongolian Cashmere Relaxed Crewneck Sweater in Heather Navy" })).toBe("navy sweater");
  });
  it("reads well for one and many", () => {
    const gap = { name: "Beige chinos", kind: "trousers" as const, color: "beige" as const, newOutfits: 1, helps: [], wearWith: [] };
    expect(aboutGaps([gap])[0].says).toBe("Beige chinos would make at least 1 new outfit with what you own.");
  });
  it("always has a word for a piece, and remembers its partner", () => {
    expect(aboutPiece(sweater, all, [], day)).toHaveLength(1);
    const diary = ["2026-11-01", "2026-11-02"].map((d) => ({ day: d, garmentIds: ["a", "b"] }));
    expect(says(aboutPiece(sweater, all, diary, day))).toMatch(/your dark jeans\. That's 2 times.*been 58 days/);
  });
  it("starts elsewhere each turn", () => {
    expect(rotate([1, 2, 3], 4)).toEqual([2, 3, 1]);
    expect(rotate([], 4)).toEqual([]);
  });
});

it("matches any garment and still shows his features", () => {
  for (const hex of ["#26262b", "#f7f7f4", "#27375a", "#bf3a37", "#000000", "#ffffff"]) {
    const colors = skinFrom(hex);
    expect(new Set(colors).size).toBe(3);
    for (const c of colors) expect(c).toMatch(/^#[0-9a-f]{6}$/);
  }
});
