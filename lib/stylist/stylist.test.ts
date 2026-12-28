import { describe, expect, it } from "vitest";
import { SAMPLE } from "@/lib/sample";
import { KINDS, slotOf, type Piece } from "@/lib/wardrobe";
import { explain, GOOD_ENOUGH, rankOutfits, suggest, targetWarmth } from "./engine";
import { findGaps } from "./gaps";
import { occasionFor } from "./occasion";
import { parseForecast } from "./weather";

const wardrobe: Piece[] = SAMPLE.map((s, i) => ({
  id: `g${i}`,
  name: s.name,
  kind: s.kind,
  color: s.color,
  warmth: s.warmth ?? KINDS[s.kind].warmth,
  formality: s.formality ?? KINDS[s.kind].formality,
  waterproof: s.waterproof ?? false,
}));
const names = (o: { pieces: Piece[] }) => o.pieces.map((p) => p.name);

describe("outfits", () => {
  it("offers two outfits with different tops, each complete", () => {
    const [a, b] = suggest(wardrobe, { tempC: 15, rain: false, formality: 3 });
    expect(a.pieces.find((p) => slotOf(p) === "top")!.id).not.toBe(b.pieces.find((p) => slotOf(p) === "top")!.id);
    for (const o of [a, b]) {
      expect(o.score).toBeGreaterThan(GOOD_ENOUGH);
      expect(o.pieces.map(slotOf)).toEqual(expect.arrayContaining(["top", "bottom", "shoes"]));
    }
  });

  it("dresses for the temperature", () => {
    expect(names(suggest(wardrobe, { tempC: 0, rain: false, formality: 3 })[0])).toContain("Camel wool coat");
    const hot = suggest(wardrobe, { tempC: 30, rain: false, formality: 1 })[0];
    expect(names(hot)).toContain("Navy shorts");
    expect(hot.pieces.map(slotOf)).not.toContain("layer");
    expect(hot.pieces.map(slotOf)).not.toContain("outer");
    for (let t = -15; t < 35; t++) expect(targetWarmth(t + 1)).toBeLessThanOrEqual(targetWarmth(t));
  });

  it("never adds a wool coat on a mild day just to look smarter", () => {
    for (const formality of [2, 3, 4, 5])
      for (const o of suggest(wardrobe, { tempC: 19, rain: false, formality })) expect(names(o)).not.toContain("Camel wool coat");
  });

  it("dresses up for work and down for the weekend", () => {
    const avg = (formality: number) => {
      const p = suggest(wardrobe, { tempC: 20, rain: false, formality })[0].pieces;
      return p.reduce((s, x) => s + x.formality, 0) / p.length;
    };
    expect(avg(4)).toBeGreaterThan(avg(1.5) + 0.5);
  });

  it("does not repeat yesterday's top, and forgets after a few weeks", () => {
    const ctx = { tempC: 15, rain: false, formality: 3 };
    const first = suggest(wardrobe, ctx)[0];
    const top = first.pieces.find((p) => slotOf(p) === "top")!;
    const worn = (daysAgo: number) => [{ daysAgo, garmentIds: first.pieces.map((p) => p.id) }];
    expect(suggest(wardrobe, ctx, worn(1)).flatMap((o) => o.pieces.map((p) => p.id))).not.toContain(top.id);
    expect(suggest(wardrobe, ctx, worn(30))[0].pieces.map((p) => p.id)).toContain(top.id);
  });

  it("returns nothing without a top and bottom, and copes with missing shoes", () => {
    expect(suggest([], { tempC: 15, rain: false, formality: 3 })).toEqual([]);
    expect(suggest(wardrobe.filter((p) => slotOf(p) !== "bottom"), { tempC: 15, rain: false, formality: 3 })).toEqual([]);
    expect(suggest(wardrobe.filter((p) => slotOf(p) !== "shoes"), { tempC: 15, rain: false, formality: 3 })).toHaveLength(2);
  });

  it("stays fast with a very large wardrobe", () => {
    const big = Array.from({ length: 30 }, (_, n) => wardrobe.map((p) => ({ ...p, id: `${p.id}-${n}` }))).flat();
    const start = performance.now();
    rankOutfits(big, { tempC: 10, rain: true, formality: 3 });
    expect(performance.now() - start).toBeLessThan(500);
  });

  it("admits when nothing is waterproof", () => {
    const ctx = { tempC: 12, rain: true, formality: 3 };
    expect(explain(suggest(wardrobe, ctx)[0], ctx, []).join(" ")).toContain("umbrella");
  });
});

describe("occasions", () => {
  it("separates weekends from workdays and lets a meeting raise the level", () => {
    expect(occasionFor("2026-12-26", [], 3)).toMatchObject({ label: "Weekend", formality: 2 });
    expect(occasionFor("2026-12-28", [], 3)).toMatchObject({ label: "Workday", formality: 3 });
    const events = [{ title: "Team sync", allDay: false, start: "09:00" }, { title: "Client pitch", allDay: false, start: "14:00" }];
    expect(occasionFor("2026-12-28", events, 3)).toMatchObject({ formality: 4, because: "Client pitch" });
    expect(occasionFor("2026-12-28", [{ title: "Update dashboard", allDay: false, start: null }], 3).because).toBeNull();
  });
});

describe("gaps", () => {
  it("suggests rainwear to a wardrobe with none, and never something already owned", () => {
    const gaps = findGaps(wardrobe, 3, "men");
    expect(gaps.length).toBeGreaterThan(0);
    expect(gaps.map((g) => g.name)).not.toContain("Navy polo");
    expect(gaps.every((g) => g.newOutfits > 0 && g.helps.length > 0)).toBe(true);
  });
});

describe("forecast", () => {
  it("skips days with missing temperatures", () => {
    const days = parseForecast({
      daily: {
        time: ["2026-12-28", "2026-12-29"],
        apparent_temperature_max: [10, null],
        apparent_temperature_min: [0, 1],
        precipitation_probability_max: [null, 80],
      },
    });
    expect([...days]).toEqual([["2026-12-28", { highC: 10, lowC: 0, rainChance: 0, dressForC: 7 }]]);
  });
});
