import { describe, expect, it } from "vitest";
import { KIND_KEYS, KINDS, slotOf, type Kind, type Piece, type Slot } from "./wardrobe";
import { canTryOn, kindsIn, offFor, putOn, tapped, zoneOf } from "./zones";

const piece = (kind: Kind, id: string = kind, over: Partial<Piece> = {}): Piece =>
  ({ id, name: id, kind, color: "navy", warmth: KINDS[kind].warmth, formality: KINDS[kind].formality, waterproof: false, ...over });
const ids = (pieces: Piece[]) => pieces.map((p) => p.id);

describe("a wardrobe on a person", () => {
  it("takes off only what covers the chosen layer", () => {
    expect(offFor("outer")).toEqual([]);
    expect(offFor("layer")).toEqual(["outer"]);
    expect(offFor("top")).toEqual(["outer", "layer"]);
    for (const z of ["bottom", "shoes", "accessory", "special"] as Slot[]) expect(offFor(z)).toEqual([]);
  });

  it("goes one layer deeper with each tap, then starts again", () => {
    const worn: Slot[] = ["bottom", "top", "layer", "outer"];
    expect(tapped("outer", "bottom", worn)).toBe("outer");
    expect(tapped("outer", "outer", worn)).toBe("layer");
    expect(tapped("layer", "layer", worn)).toBe("top");
    expect(tapped("top", "top", worn)).toBe("outer");
    expect(tapped("outer", "outer", ["top", "outer"])).toBe("top");
    expect(tapped("bottom", "bottom", worn)).toBe("bottom");
  });

  it("swaps like for like, and a dress for a top and bottom", () => {
    const outfit = [piece("shirt"), piece("jeans"), piece("sweater"), piece("boots")];
    expect(ids(putOn(outfit, piece("tshirt")))).toEqual(["jeans", "sweater", "boots", "tshirt"]);
    expect(ids(putOn(outfit, piece("dress")))).toEqual(["sweater", "boots", "dress"]);
    expect(ids(putOn([piece("dress"), piece("boots")], piece("skirt")))).toEqual(["boots", "skirt"]);
    expect(ids(putOn(outfit, piece("jeans")))).toEqual(["shirt", "sweater", "boots"]);
  });

  it("finds a place for every kind, and keeps sport clothes off the figure", () => {
    for (const kind of KIND_KEYS) expect(zoneOf(piece(kind))).toBe(slotOf({ kind }));
    const cleats = piece("sneakers", "cleats", { everyday: false });
    expect(zoneOf(cleats)).toBe("special");
    expect(canTryOn(cleats)).toBe(false);
    expect(kindsIn([piece("shirt"), piece("tshirt"), piece("shirt", "b")])).toEqual([{ kind: "tshirt", n: 1 }, { kind: "shirt", n: 2 }]);
  });
});
