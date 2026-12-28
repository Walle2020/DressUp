import { describe, expect, it } from "vitest";
import { bucketsOf, kindsOf, VIEWS, type View } from "./buckets";
import { COLOR_KEYS, KIND_KEYS, KINDS, type Color, type Kind, type Piece } from "./wardrobe";

const piece = (kind: Kind, color: Color = "navy", over: Partial<Piece> = {}): Piece =>
  ({ id: `${kind}-${color}`, name: `${color} ${kind}`, kind, color, warmth: KINDS[kind].warmth, formality: KINDS[kind].formality, waterproof: false, ...over });
const titles = (pieces: Piece[], view: View) => bucketsOf(pieces, view).map((b) => b.title);

describe("buckets", () => {
  it("puts every kind and color in exactly one group, whichever way they are sorted", () => {
    const all = KIND_KEYS.flatMap((k) => COLOR_KEYS.map((c) => piece(k, c)));
    for (const view of Object.keys(VIEWS) as View[]) {
      const ids = bucketsOf(all, view).flatMap((b) => b.items.map((p) => p.id));
      expect(ids.length).toBe(all.length);
      expect(new Set(ids).size).toBe(all.length);
    }
    expect(kindsOf(all).length).toBe(KIND_KEYS.length);
  });
  it("sorts by color, style and season", () => {
    expect(titles([piece("polo", "denim"), piece("jeans", "navy"), piece("shirt", "cream")], "color")).toEqual(["White and cream", "Navy and blue"]);
    expect(titles([piece("tshirt"), piece("shirt", "white", { formality: 3.4 }), piece("blazer")], "style")).toEqual(["Very casual", "Smart casual", "Business"]);
    expect(titles([piece("coat"), piece("tshirt"), piece("jeans"), piece("accessory")], "season")).toEqual(["Hot weather", "Mild weather", "Cold weather", "Any weather"]);
    expect(bucketsOf([piece("sneakers"), piece("sandals")], "season").map((b) => b.items[0].kind)).toEqual(["sandals", "sneakers"]);
  });
  it("copes with values outside the usual range", () => {
    expect(titles([piece("shirt", "white", { formality: 0 }), piece("shirt", "white", { formality: 9 })], "style")).toEqual(["Very casual", "Formal"]);
  });
});
