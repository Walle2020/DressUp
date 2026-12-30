import { describe, expect, it } from "vitest";
import { KINDS, type Kind, type Piece } from "@/lib/wardrobe";
import { payoff } from "./payoff";

const p = (id: string, kind: Kind): Piece => ({ id, name: id, kind, color: "navy", warmth: KINDS[kind].warmth, formality: KINDS[kind].formality, waterproof: false });
const [shirt, tee, knit, chinos, jeans, boots] = [p("Oxford", "shirt"), p("Tee", "tshirt"), p("Turtleneck", "sweater"), p("Chinos", "trousers"), p("Jeans", "jeans"), p("Boots", "boots")];
const spare = Array.from({ length: 14 }, (_, i) => p(`Spare ${i}`, "tshirt"));
const all = [shirt, tee, knit, chinos, jeans, boots, ...spare];
const on = (day: string, ...pieces: Piece[]) => ({ day, garmentIds: pieces.map((x) => x.id) });
const DAY = "2026-12-30";

describe("what choosing an outfit adds up to", () => {
  it("marks the first one, and does not count today's own entry as the past", () => {
    expect(payoff([shirt, chinos], all, [on(DAY, shirt, chinos)], DAY)).toEqual({ fact: "The first outfit in your diary", worn: 2, total: 20, fresh: 2 });
  });
  it("welcomes back what has been forgotten longest", () => {
    const diary = [on("2026-11-01", knit, jeans), on("2026-11-20", jeans), on("2026-12-29", shirt)];
    expect(payoff([knit, jeans, shirt], all, diary, DAY)).toMatchObject({ fact: "Your turtleneck: back after 59 days", worn: 3, fresh: 0 });
  });
  it("notices passing a share of the wardrobe, once", () => {
    const diary = [on("2026-12-28", shirt, chinos), on("2026-12-29", tee, jeans)];
    expect(payoff([knit, jeans], all, diary, DAY)).toMatchObject({ fact: "You've now worn a quarter of your wardrobe", worn: 5 });
    expect(payoff([boots, jeans], all, [...diary, on("2026-12-27", knit)], DAY).fact).toBe("New to your diary: boots");
  });
  it("tells a new pairing from a favorite", () => {
    const diary = [on("2026-12-26", shirt, chinos), on("2026-12-27", tee, jeans), on("2026-12-28", shirt, chinos)];
    expect(payoff([shirt, jeans], all, diary, DAY).fact).toBe("A new pairing: oxford and jeans");
    expect(payoff([shirt, chinos], all, diary, DAY).fact).toContain("Worn 3 times now");
  });
  it("leaves out clothes that never go in an outfit", () => {
    const cycling = { ...p("Cycling shoes", "shoes"), everyday: false };
    expect(payoff([shirt], [...all, cycling, p("Trunks", "swimwear" as Kind)].filter((x) => KINDS[x.kind]), [], DAY).total).toBe(20);
  });
});
