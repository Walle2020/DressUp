import { describe, expect, it } from "vitest";
import { SAMPLE } from "@/lib/sample";
import { KINDS, slotOf, type Color, type Kind, type Piece } from "@/lib/wardrobe";
import { headline, tipFor } from "./brief";
import { explain, GOOD_ENOUGH, likeness, rankOutfits, scoreOutfit, suggest, surprises, targetWarmth, TOO_ALIKE } from "./engine";
import { findGaps, taste, dealGaps, extrasFor, gapsOn } from "./gaps";
import { onTop } from "../zones";
import { ideas, looks } from "./ideas";
import { oneOf } from "./payoff";
import { deal } from "../turns";
import { addDays } from "../dates";
import { learn, type Turned } from "./learn";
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
    expect(explain(suggest(wardrobe, ctx)[0], ctx, []).join(" ")).toContain("nothing here is waterproof");
  });
});

describe("occasions", () => {
  const event = (title: string, start: string | null = "14:00") => ({ title, start, allDay: !start });
  const [saturday, monday] = ["2026-12-26", "2026-12-28"];

  it("separates weekends from workdays and lets a meeting raise the level", () => {
    expect(occasionFor(saturday, [], 3)).toMatchObject({ key: "relaxed", formality: 2 });
    expect(occasionFor(monday, [], 3)).toMatchObject({ key: "work", formality: 3 });
    expect(occasionFor(monday, [event("Team sync"), event("Client pitch")], 3)).toMatchObject({ key: "work", formality: 4, because: { title: "Client pitch" } });
    expect(occasionFor(monday, [event("Update dashboard", null)], 3).because).toBeNull();
    expect(occasionFor(saturday, [event("Sam's wedding")], 3)).toMatchObject({ key: "formal", formality: 5 });
    expect(occasionFor(saturday, [event("Dinner with Kim")], 4)).toMatchObject({ key: "dinner", formality: 3 });
  });

  it("dresses for exercise on a day off, and only packs for it on a workday", () => {
    expect(occasionFor(saturday, [event("Hike")], 3)).toMatchObject({ key: "active", pack: null });
    expect(occasionFor(monday, [event("Gym", "18:00")], 3)).toMatchObject({ key: "work", pack: { title: "Gym" } });
  });

  it("recognises days at home, off and on the road", () => {
    expect(occasionFor(monday, [event("WFH", null)], 4).key).toBe("home");
    expect(occasionFor(monday, [event("Public holiday", null)], 4)).toMatchObject({ key: "relaxed", formality: 2 });
    expect(occasionFor(monday, [event("Flight to Lisbon")], 4).key).toBe("travel");
  });

  it("lets the person overrule the calendar", () => {
    expect(occasionFor(monday, [event("Client pitch")], 4, "relaxed")).toMatchObject({ key: "relaxed", formality: 2, because: null });
  });

  it("picks clothes to move in on an active day", () => {
    const { formality, avoid } = occasionFor(saturday, [], 3, "active");
    const kinds = suggest(wardrobe, { tempC: 22, rain: false, formality, avoid })[0].pieces.map((p) => p.kind);
    expect(kinds).toEqual(expect.arrayContaining(["tshirt", "shorts", "sneakers"]));
  });
});

describe("the day in words", () => {
  const cold = { highC: 4, lowC: -5, rainChance: 70, snow: false, windKmh: 10, uv: 1, dressForC: 1.3 };
  it("names the weather and what the day is for", () => {
    const pitch = occasionFor("2026-12-28", [{ title: "Client pitch", start: "13:00", allDay: false }], 3);
    expect(headline(cold, pitch)).toBe("Freezing and wet, with “Client pitch” at 13:00");
    expect(headline(undefined, occasionFor("2026-12-26", [], 3))).toBe("Dressing for a day off");
  });
  it("gives one friendly tip, and dresses the mascot to match", () => {
    const day = occasionFor("2026-12-28", [], 3);
    expect(tipFor(cold, day)).toEqual({ text: "Brr, it's cold out there. Take a hat, gloves, and an umbrella.", wears: ["hat", "gloves", "umbrella"] });
    const shell: Piece = { ...wardrobe[0], kind: "raincoat", waterproof: true };
    expect(tipFor(cold, day, [shell])?.text).toBe("Brr, it's cold out there. Take a hat and gloves.");
    expect(tipFor({ ...cold, snow: true }, day)).toEqual({ text: "Snow today. Take a hat and gloves.", wears: ["hat", "gloves"] });
    expect(tipFor({ ...cold, dressForC: 12, windKmh: 50 }, day)).toEqual({ text: "Wet and windy. Take something with a hood.", wears: [] });
    expect(tipFor({ ...cold, dressForC: 27, highC: 30, lowC: 22, rainChance: 0, uv: 8 }, day)?.wears).toEqual(["sunglasses"]);
  });
  it("has something to say on an easy day, and nothing without a forecast", () => {
    const day = occasionFor("2026-12-28", [], 3);
    const easy = { ...cold, dressForC: 18, highC: 20, lowC: 14, rainChance: 5 };
    expect(tipFor(easy, day)?.text).toMatch(/^No umbrella/);
    expect(tipFor({ ...easy, highC: 24, lowC: 10 }, day)?.text).toMatch(/layer/);
    expect(tipFor(undefined, day)).toBeNull();
  });
});

describe("learning", () => {
  const ctx = { tempC: 8, rain: false, formality: 3 };
  const day = "2026-12-28";
  const kindOf = (id: string) => wardrobe.find((p) => p.id === id)?.kind;
  const [first] = suggest(wardrobe, ctx);
  const ids = first.pieces.map((p) => p.id);
  const no = (over: Partial<Turned>): Turned => ({ day: "2026-12-20", occasion: "work", garmentIds: ids, reason: "clash", garmentId: null, ...over });
  const after = (...t: Turned[]) => {
    const l = learn(t, day, "work", kindOf);
    return suggest(wardrobe, { ...ctx, tempC: ctx.tempC + l.tempC, formality: ctx.formality + l.formality, disliked: l.disliked, clashes: l.clashes });
  };
  const core = (o: { pieces: Piece[] }) => o.pieces.filter((p) => !["shoes", "outer"].includes(slotOf(p))).map((p) => p.id).sort().join();

  it("does not offer a rejected outfit again that day, whatever the reason", () => {
    for (const reason of ["dressy", "casual", "warm", "cold", "clash"] as const)
      expect(after(no({ day, reason })).map(core)).not.toContain(core(first));
  });
  it("remembers a clash on other days, but not a passing complaint", () => {
    expect(after(no({})).map(core)).not.toContain(core(first));
    expect(after(no({ reason: "warm" })).length).toBe(2);
    expect(learn([no({ reason: "warm" })], day, "work", kindOf).clashes).toEqual([]);
  });
  it("drops a piece you do not want", () => {
    const top = first.pieces.find((p) => slotOf(p) === "top")!.id;
    expect(after(no({ reason: "item", garmentId: top })).flatMap((o) => o.pieces.map((p) => p.id))).not.toContain(top);
  });
  it("adjusts in small capped steps, and dress level only for the same kind of day", () => {
    const many = Array.from({ length: 20 }, () => [no({ reason: "cold" }), no({ reason: "casual" })]).flat();
    expect(learn(many, day, "work", kindOf)).toMatchObject({ tempC: -4, formality: 1 });
    expect(learn(many, day, "relaxed", kindOf).formality).toBe(0);
    expect(learn([no({ reason: "warm" })], day, "work", kindOf).tempC).toBe(1);
  });
});

describe("the second outfit", () => {
  it("looks different, not just different underneath", () => {
    const visible = (o: { pieces: Piece[] }) => (o.pieces.find((p) => slotOf(p) === "layer") ?? o.pieces.find((p) => slotOf(p) === "top"))!.id;
    for (const tempC of [-3, 5, 12, 20, 28])
      for (const formality of [2, 3]) {
        const [a, b] = suggest(wardrobe, { tempC, rain: false, formality });
        expect(visible(a)).not.toBe(visible(b));
      }
  });

  it("changes the coat too, because the outermost piece is most of what anyone sees", () => {
    const make = (id: string, kind: Kind, color: Color, pattern?: Piece["pattern"]): Piece =>
      ({ id, name: id, kind, color, pattern, warmth: KINDS[kind].warmth, formality: KINDS[kind].formality, waterproof: false });
    const closet = [
      make("plaid jacket", "jacket", "grey", "checked"), make("wool coat", "coat", "navy"),
      make("cream quarter-zip", "sweater", "cream"), make("charcoal quarter-zip", "sweater", "grey"), make("navy sweater", "sweater", "navy"),
      make("blue shirt", "shirt", "blue"), make("white shirt", "shirt", "white"), make("grey T-shirt", "tshirt", "grey"),
      make("charcoal trousers", "trousers", "grey"), make("cream chinos", "trousers", "cream"),
    ];
    for (const tempC of [0, 5, 10])
      for (const formality of [2, 3]) {
        const [a, b] = suggest(closet, { tempC, rain: false, formality });
        expect(likeness(a, b), `${tempC} degrees`).toBeLessThanOrEqual(TOO_ALIKE);
        const outer = (o: typeof a) => o.pieces.find((p) => slotOf(p) === "outer")?.id;
        expect(outer(a)).not.toBe(outer(b));
      }
  });
});

describe("patterns", () => {
  it("does not put two prints together when a plain option exists", () => {
    const print = wardrobe.map((p) => (["shirt", "trousers"].includes(p.kind) ? { ...p, pattern: "checked" as const } : p));
    for (const o of suggest(print, { tempC: 20, rain: false, formality: 3 }))
      expect(o.pieces.filter((p) => p.pattern === "checked").length).toBeLessThan(2);
  });
});

describe("gaps", () => {
  const shopper = { workFormality: 3, shopFor: "men" as const, style: null, ageRange: null };

  it("stays quick with a full wardrobe", () => {
    const big = Array.from({ length: 6 }, (_, n) => wardrobe.map((p) => ({ ...p, id: `${p.id}-${n}` }))).flat();
    const start = performance.now();
    findGaps(big, shopper);
    const took = performance.now() - start;
    expect(took).toBeLessThan(800);
  });

  it("follows a stated style, and shows what to wear each piece with", () => {
    const classic = findGaps(wardrobe, { ...shopper, style: "classic" }, 6);
    const bold = findGaps(wardrobe, { ...shopper, style: "bold" }, 6);
    expect(classic.map((g) => g.name)).not.toEqual(bold.map((g) => g.name));
    const ids = new Set(wardrobe.map((p) => p.id));
    for (const g of classic) { expect(g.wearWith.length).toBeGreaterThan(1); expect(g.wearWith.every((id) => ids.has(id))).toBe(true); }
  });

  it("lets age settle only near ties, and never overrule a stated style", () => {
    const loafers = { suits: ["classic" as const] };
    expect(taste(loafers, { style: null, ageRange: "45-54" })).toBeCloseTo(1.1);
    expect(taste(loafers, { style: null, ageRange: "18-24" })).toBe(1);
    for (const ageRange of [null, "18-24", "65+"] as const) expect(taste(loafers, { style: "sporty", ageRange })).toBe(0.7);
  });

  it("suggests rainwear to a wardrobe with none, and never something already owned", () => {
    const gaps = findGaps(wardrobe, shopper);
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
    expect([...days]).toEqual([["2026-12-28", { highC: 10, lowC: 0, rainChance: 0, snow: false, windKmh: 0, uv: 0, dressForC: 7 }]]);
  });
});

describe("cold feet", () => {
  const sandals: Piece = { id: "sandals", name: "Leather sandals", kind: "sandals", color: "brown", ...KINDS.sandals, waterproof: false };
  const barefoot = [...wardrobe.filter((p) => slotOf(p) !== "shoes"), sandals];
  const worn = (ctx: { tempC: number; rain: boolean }) => suggest(barefoot, { ...ctx, formality: 2 }).map((o) => o.pieces.some((p) => p.kind === "sandals"));

  it("would rather suggest no shoes than sandals in the cold or rain", () => {
    expect(worn({ tempC: 4, rain: false })).toEqual([false, false]);
    expect(worn({ tempC: 22, rain: true })).toEqual([false, false]);
    expect(worn({ tempC: 26, rain: false })).toEqual([true, true]);
  });
});

describe("a surprise", () => {
  it("lands only on outfits that suit the day, and never on the two already shown", () => {
    for (const ctx of [{ tempC: 0, rain: false, formality: 3 }, { tempC: 12, rain: true, formality: 2 }, { tempC: 28, rain: false, formality: 1 }]) {
      const offered = suggest(wardrobe, ctx);
      const found = surprises(wardrobe, ctx, [], offered);
      const key = (o: { pieces: Piece[] }) => o.pieces.map((p) => p.id).sort().join();
      expect(found.length).toBeGreaterThan(1);
      expect(new Set(found.map(key)).size).toBe(found.length);
      const best = rankOutfits(wardrobe, ctx)[0].score;
      for (const o of found) {
        expect(offered.map(key)).not.toContain(key(o));
        expect(o.score).toBeGreaterThanOrEqual(best - 5);
        if (ctx.tempC < 10) expect(o.pieces.map((p) => p.kind)).not.toEqual(expect.arrayContaining(["shorts"]));
      }
    }
  });
});

describe("how an outfit felt", () => {
  const worn = (felt: "great" | "fine" | "off", ...ids: string[]) => ({ garmentIds: ids, felt });
  const kindOf = (id: string) => wardrobe.find((p) => p.id === id)?.kind;
  const of = (slot: string) => wardrobe.filter((p) => slotOf(p) === slot).map((p) => p.id);
  const [top, bottom, shoes] = [of("top")[0], of("bottom")[0], of("shoes")[0]];
  const from = (...list: ReturnType<typeof worn>[]) => learn([], "2026-12-30", "work", kindOf, list).clashes;

  it("brings back what felt great a little more, and what did not less", () => {
    const pieces = [top, bottom, shoes].map((id) => wardrobe.find((p) => p.id === id)!);
    const score = (clashes: ReturnType<typeof from>) => scoreOutfit(pieces, { tempC: 15, rain: false, formality: 3, clashes }, []);
    expect(score(from(worn("great", top, bottom, shoes)))).toBeCloseTo(score([]) + 2);
    expect(score(from(worn("off", top, bottom, shoes)))).toBeCloseTo(score([]) - 5);
  });
  it("goes by the newest answer, counts it once, and ignores fine", () => {
    expect(from(worn("great", top, bottom), worn("great", bottom, top))).toHaveLength(1);
    expect(from(worn("great", top, bottom), worn("off", top, bottom))).toEqual([{ ids: [top, bottom], cost: 5 }]);
    expect(from(worn("fine", top, bottom))).toEqual([]);
  });
});

describe("the day's suggestions", () => {
  const ranked = (["coat", "shoes", "blazer", "coat", "boots", "polo", "jeans", "shoes", "sweater", "skirt", "shirt"] as const).map((kind, n) => ({ kind, n }));
  const on = (turn: number) => dealGaps(ranked, turn).gaps;
  it("changes completely from one turn to the next, and holds still within one", () => {
    for (let t = 0; t < 10; t++) {
      const [a, b] = [on(t), on(t + 1)];
      expect(a).toHaveLength(3);
      expect(a.some((g) => b.includes(g))).toBe(false);
      expect(new Set(a.map((g) => g.kind)).size).toBe(3);
    }
    expect(on(4)).toEqual(on(4));
  });
  it("gives every turn one of the best", () => {
    for (let t = 0; t < 3; t++) expect(on(t)[0].n).toBeLessThan(4);
  });
  it("copes with little or nothing to suggest", () => {
    expect(dealGaps([], 5)).toEqual({ gaps: [], round: 5 });
    expect(dealGaps(ranked.slice(0, 2), 5).gaps).toHaveLength(2);
    const four = ranked.slice(0, 3).concat(ranked[4]);
    expect(dealGaps(four, 0).gaps.some((g) => dealGaps(four, 1).gaps.includes(g))).toBe(false);
  });
  it("moves on to other products once everything has been shown", () => {
    expect([0, 1, 2, 3, 6].map((t) => dealGaps(ranked, t).round)).toEqual([0, 0, 0, 1, 2]);
    expect([0, 1, 2].map((r) => deal([1, 2, 3, 4, 5], r, 2))).toEqual([[1, 2], [3, 4], [5, 1]]);
    expect(deal([1, 2], 7, 4)).toEqual([2, 1]);
    expect(deal([], 7, 4)).toEqual([]);
  });
  it("draws on more than a few ideas for an ordinary wardrobe", () => {
    const shopper = { workFormality: 3, shopFor: "men" as const, style: null, ageRange: null };
    const seen = new Set(Array.from({ length: 7 }, (_, t) => gapsOn(t, wardrobe, shopper).gaps).flat().map((g) => g.name));
    expect(seen.size).toBeGreaterThanOrEqual(6);
  });
});

describe("outfits on the figure", () => {
  const key = (o: { pieces: Piece[] }) => o.pieces.map((p) => p.id).sort().join();
  it("has plenty to turn through, each clearly unlike the last", () => {
    for (const tempC of [0, 12, 27]) {
      const all = ideas(wardrobe, { tempC, rain: false });
      expect(all.length).toBeGreaterThanOrEqual(6);
      expect(new Set(all.map(key)).size).toBe(all.length);
      expect(likeness(all[0], all[1])).toBeLessThan(0.6);
      for (const o of all) expect(o.pieces.map(slotOf)).toEqual(expect.arrayContaining(["bottom", "shoes"]));
    }
  });
  it("never has the same kind of thing on top twice running, whatever the weather", () => {
    for (const tempC of [-8, 3, 12]) {
      const all = looks(wardrobe, { tempC, rain: false });
      const tops = all.map((look) => onTop(look.pieces));
      expect(all.length).toBeGreaterThanOrEqual(6);
      tops.forEach((t, i) => expect(t).not.toBe(tops[(i + 1) % tops.length]));
      expect(tops.filter((t) => t === "outer").length).toBeLessThanOrEqual(all.length / 2);
      expect(new Set(all.map(key)).size).toBe(all.length);
    }
  });
  it("only takes a coat off an outfit made for the day, and never down to a shirt in the cold", () => {
    for (const tempC of [-8, 3]) {
      const day = new Set(ideas(wardrobe, { tempC, rain: false }).map(key));
      for (const { pieces, over } of looks(wardrobe, { tempC, rain: false })) {
        expect(day.has(key({ pieces: over ? [...pieces, over] : pieces }))).toBe(true);
        expect(["outer", "layer"]).toContain(onTop(pieces));
      }
    }
  });
  it("turns through what there is when only one kind can be on top", () => {
    const plain = wardrobe.filter((p) => ["top", "bottom", "shoes"].includes(slotOf(p)));
    expect(looks(plain, { tempC: 3, rain: false }).length).toBeGreaterThan(2);
    expect(looks([], { tempC: 3, rain: false })).toEqual([]);
  });
  it("still changes for a small wardrobe, and copes with none", () => {
    const few = (["tshirt", "tshirt", "jeans", "sneakers"] as const).map((kind, i) => wardrobe.find((p) => p.kind === kind && (i !== 1 || p !== wardrobe.find((x) => x.kind === kind)))).filter((p) => p !== undefined);
    expect(ideas(few, { tempC: 5, rain: true }).length).toBeGreaterThan(few.length > 3 ? 1 : 0);
    expect(ideas([], { tempC: 5, rain: false })).toEqual([]);
  });
});

describe("one thing to buy for an outfit", () => {
  const shopper = { workFormality: 3, shopFor: "men" as const, style: null, ageRange: null };
  const cold = { tempC: 3, rain: false, formality: 3 };
  const [outfit] = suggest(wardrobe, cold);
  it("names it as a person would", () => {
    expect(["Navy blazer", "Olive field jacket", "Beige chinos", "Navy midi dress"].map(oneOf)).toEqual(["a navy blazer", "an olive field jacket", "beige chinos", "a navy midi dress"]);
  });
  it("finishes an outfit that lacks something for the day", () => {
    const bare = outfit.pieces.filter((p) => slotOf(p) !== "outer");
    const [first] = extrasFor(bare, bare, cold, shopper);
    expect(slotOf(first)).toBe("outer");
    expect(first.replaces).toBeNull();
  });
  it("never makes it worse, offers what is already owned, or picks for the wrong person", () => {
    for (const ctx of [cold, { tempC: 28, rain: false, formality: 2 }, { tempC: 14, rain: true, formality: 4 }]) {
      const { pieces } = suggest(wardrobe, ctx)[0];
      for (const e of extrasFor(pieces, wardrobe, ctx, shopper, 9)) {
        expect(["skirt", "dress", "blouse"]).not.toContain(e.kind);
        expect(wardrobe.some((p) => p.kind === e.kind && p.color === e.color)).toBe(false);
        if (e.replaces) expect(slotOf(pieces.find((p) => p.id === e.replaces)!)).toBe(slotOf(e));
        if (ctx.tempC > 25) expect(["coat", "sweater", "hoodie"]).not.toContain(e.kind);
      }
    }
  });
});
