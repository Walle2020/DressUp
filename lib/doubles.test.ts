import { describe, expect, it } from "vitest";
import { doubles, repeats, swap, type Owned } from "./doubles";

const g = (id: string, over: Partial<Owned> = {}): Owned => ({ id, name: "Navy sweater", brand: null, kind: "sweater", color: "navy", pattern: "plain", source: "photo", returnedOn: null, purchasedOn: null, apart: [], createdAt: new Date("2026-12-01T10:00:00Z"), ...over });
const mail = (id: string, over: Partial<Owned> = {}) => g(id, { name: "Navy merino crewneck", brand: "Acme", source: "gmail", ...over });
const asked = (list: Owned[]) => doubles(list).map((d) => [d.piece.id, d.candidates.map((c) => c.id)]);

describe("possible doubles", () => {
  it("asks about a photo of something on a receipt, whichever came first", () => {
    expect(asked([mail("m"), g("p")])).toEqual([["p", ["m"]]]);
    expect(asked([g("p"), mail("m")])).toEqual([["p", ["m"]]]);
  });
  it("offers every receipt it could be, likeliest first", () => {
    expect(asked([mail("cardigan", { name: "Navy cardigan", kind: "cardigan" }), mail("m"), mail("same", { name: "Navy sweater" }), g("p")])).toEqual([["p", ["same", "m", "cardigan"]]]);
  });
  it("allows for bad light or a different word, but not both", () => {
    expect(asked([mail("m", { color: "black" }), g("p")])).toHaveLength(1);
    expect(asked([mail("m", { color: "black", kind: "cardigan" }), g("p")])).toHaveLength(0);
  });
  it("does not ask about another pattern, color or brand, or something sent back", () => {
    for (const other of [{ pattern: "striped" as const }, { color: "red" as const }, { returnedOn: "2026-01-02" }]) expect(asked([mail("m", other), g("p")])).toHaveLength(0);
    expect(asked([mail("m"), g("p", { brand: "Zenith" })])).toHaveLength(0);
  });
  it("asks about photos that were not read together, unless type or color differ", () => {
    const later = { createdAt: new Date("2026-12-09T10:00:00Z") };
    expect(asked([g("old"), g("new", later)])).toEqual([["new", ["old"]]]);
    expect(asked([g("old"), g("new", { ...later, color: "black" })])).toHaveLength(0);
  });
  it("leaves two orders alone, and photos read together: whoever read those told them apart", () => {
    expect(asked([mail("a"), mail("b")])).toHaveLength(0);
    expect(asked([g("a"), g("b")])).toHaveLength(0);
  });
  it("does not take a belt for a hat", () => {
    const acc = { kind: "accessory" as const, color: "brown" as const };
    expect(asked([mail("m", { ...acc, name: "Leather belt" }), g("p", { ...acc, name: "Brown hat" })])).toHaveLength(0);
  });
  it("ignores the example clothes, and never asks twice", () => {
    expect(asked([mail("m", { source: "sample" }), g("p")])).toHaveLength(0);
    expect(asked([mail("m"), g("p", { apart: ["m"] })])).toHaveLength(0);
  });
  it("counts a piece once in an outfit that had both", () => {
    expect(swap(["a", "p", "m"], "p", "m")).toEqual(["a", "m"]);
  });
});

describe("pieces to leave out without asking", () => {
  const own = { status: "owned" }, wait = { status: "review" };
  const left = (list: (Owned & { status: string })[]) => repeats(list).map((r) => [r.extra.id, r.match.id, `${r.from.id}>${r.into.id}`]);
  it("leaves out every new photo of something already here", () => {
    expect(left([{ ...mail("m"), ...own }, { ...g("p"), ...wait }, { ...g("q"), ...wait }])).toEqual([["p", "m", "p>m"], ["q", "m", "q>m"]]);
  });
  it("puts an older photo into a new receipt, which knows more", () => {
    expect(left([{ ...g("p"), ...own }, { ...mail("m"), ...wait }])).toEqual([["m", "p", "p>m"]]);
  });
  it("lets one photo account for one new order, not all of them", () => {
    expect(left([{ ...g("p"), ...own }, { ...mail("a"), ...wait }, { ...mail("b"), ...wait }])).toHaveLength(1);
  });
  it("keeps pieces photographed together apart when all of it is new", () => {
    expect(left([{ ...mail("m"), ...wait }, { ...g("p"), ...wait }, { ...g("q"), ...wait }])).toHaveLength(1);
  });
  it("does not take a later purchase for what an old photo showed", () => {
    expect(left([{ ...g("p"), ...own }, { ...mail("m", { purchasedOn: "2026-12-20" }), ...wait }])).toHaveLength(0);
  });
  it("leaves owned pieces and new ones alone", () => {
    expect(left([{ ...mail("m"), ...own }, { ...g("p"), ...own }, { ...g("r", { color: "red" }), ...wait }])).toHaveLength(0);
  });
});
