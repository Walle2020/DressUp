import { COLORS, KINDS, slotOf, type Color, type Kind, type Pattern, type Piece } from "@/lib/wardrobe";
import { daysBetween } from "@/lib/dates";
import type { AgeRange, StyleKey } from "@/lib/person";
import { GOOD_ENOUGH, KEEP_FEW, rankOutfits, type DayContext } from "./engine";

interface Staple {
  name: string;
  kind: Kind;
  color: Color;
  warmth?: number;
  formality?: number;
  waterproof?: boolean;
  pattern?: Pattern;
  for: "men" | "women" | "all";
  /** Styles it suits best. Without any, it suits everyone. */
  suits?: StyleKey[];
}

export const STAPLES: Staple[] = [
  { name: "White T-shirt", kind: "tshirt", color: "white", for: "all", suits: ["minimal", "relaxed"] },
  { name: "Navy T-shirt", kind: "tshirt", color: "navy", for: "all", suits: ["relaxed", "sporty"] },
  { name: "White button-down shirt", kind: "shirt", color: "white", formality: 3.5, for: "all", suits: ["classic", "minimal"] },
  { name: "Light blue Oxford shirt", kind: "shirt", color: "light blue", for: "all", suits: ["classic"] },
  { name: "Navy polo", kind: "polo", color: "navy", for: "men" },
  { name: "Cream silk blouse", kind: "blouse", color: "cream", formality: 3.5, for: "women", suits: ["classic", "minimal"] },
  { name: "Grey merino sweater", kind: "sweater", color: "grey", for: "all", suits: ["minimal", "classic"] },
  { name: "Navy crewneck sweater", kind: "sweater", color: "navy", for: "all" },
  { name: "Navy blazer", kind: "blazer", color: "navy", for: "all", suits: ["classic"] },
  { name: "Olive field jacket", kind: "jacket", color: "olive", for: "all", suits: ["relaxed"] },
  { name: "Black waterproof rain jacket", kind: "raincoat", color: "black", waterproof: true, for: "all" },
  { name: "Beige trench coat", kind: "raincoat", color: "beige", formality: 4, waterproof: true, for: "all", suits: ["classic"] },
  { name: "Charcoal wool coat", kind: "coat", color: "grey", for: "all", suits: ["classic", "minimal"] },
  { name: "Dark straight-leg jeans", kind: "jeans", color: "denim", formality: 2.5, for: "all", suits: ["relaxed", "minimal"] },
  { name: "Beige chinos", kind: "trousers", color: "beige", for: "all" },
  { name: "Grey wool trousers", kind: "trousers", color: "grey", formality: 4, for: "all", suits: ["classic"] },
  { name: "Navy shorts", kind: "shorts", color: "navy", for: "all" },
  { name: "Black midi skirt", kind: "skirt", color: "black", for: "women" },
  { name: "Navy midi dress", kind: "dress", color: "navy", formality: 3.5, for: "women" },
  { name: "White leather sneakers", kind: "sneakers", color: "white", formality: 2, for: "all", suits: ["minimal", "relaxed", "sporty"] },
  { name: "Brown leather loafers", kind: "shoes", color: "brown", formality: 3.5, for: "all", suits: ["classic"] },
  { name: "Black dress shoes", kind: "shoes", color: "black", formality: 4.5, for: "all", suits: ["classic"] },
  { name: "Grey hoodie", kind: "hoodie", color: "grey", for: "all", suits: ["sporty", "relaxed"] },
  { name: "Running shoes", kind: "sneakers", color: "black", formality: 1, for: "all", suits: ["sporty"] },
  { name: "Navy and white striped T-shirt", kind: "tshirt", color: "navy", pattern: "striped", for: "all", suits: ["bold", "classic"] },
  { name: "Burgundy sweater", kind: "sweater", color: "burgundy", for: "all", suits: ["bold"] },
  { name: "Green overshirt", kind: "jacket", color: "green", warmth: 2, for: "all", suits: ["bold", "relaxed"] },
  { name: "Floral midi dress", kind: "dress", color: "multicolor", pattern: "floral", formality: 3, for: "women", suits: ["bold"] },
  { name: "Floral short-sleeve shirt", kind: "shirt", color: "multicolor", pattern: "floral", warmth: 1, formality: 2, for: "men", suits: ["bold"] },
  { name: "Waterproof brown boots", kind: "boots", color: "brown", waterproof: true, for: "all" },
];

const TEMPERATURES = [["freezing", 0], ["cool", 11], ["mild", 18], ["hot", 28]] as const;

function scenarios(workFormality: number): { label: string; ctx: DayContext; weight: number }[] {
  return TEMPERATURES.flatMap(([temp, tempC]) =>
    [false, true].flatMap((rain) => {
      const weather = `${temp}${rain ? ", rainy" : ""}`;
      const w = rain ? 0.4 : 1;
      return [
        { label: `${weather} workdays`, ctx: { tempC, rain, formality: workFormality }, weight: 5 * w },
        { label: `${weather} weekends`, ctx: { tempC, rain, formality: Math.min(2, workFormality) }, weight: 2 * w },
        { label: `${weather} client days`, ctx: { tempC, rain, formality: 4 }, weight: 0.7 * w },
      ];
    }),
  );
}

export interface Gap {
  name: string;
  kind: Kind;
  color: Color;
  /** Distinct outfits using this piece that work in at least one kind of day. A lower bound: only the likeliest partners are tried. */
  newOutfits: number;
  /** The kinds of day it improves most, most improved first. */
  helps: string[];
  /** Your own clothes that go with it, from the best outfit it makes possible. */
  wearWith: string[];
}

export interface Shopper { workFormality: number; shopFor: "men" | "women" | "all"; style: StyleKey | null; ageRange: AgeRange | null }

/**
 * How well a staple fits someone's taste, as a multiplier on how much it helps their outfits.
 * A stated style counts for a lot. Age counts only without one, and only enough to settle a near tie.
 */
export function taste(staple: Pick<Staple, "suits">, { style, ageRange }: Pick<Shopper, "style" | "ageRange">): number {
  if (!staple.suits) return 1;
  if (style) return staple.suits.includes(style) ? 1.5 : 0.7;
  const younger = ageRange === "18-24" || ageRange === "25-34";
  const lean: StyleKey[] = !ageRange ? [] : younger ? ["relaxed", "sporty"] : ["classic"];
  return staple.suits.some((s) => lean.includes(s)) ? 1.1 : 1;
}

/** Tries each staple against the wardrobe and keeps the ones that improve real days, the most useful first. */
function rankGaps(wardrobe: Piece[], shopper: Shopper): Gap[] {
  const { workFormality, shopFor, style } = shopper;
  const days = scenarios(workFormality).map((s) => ({
    ...s,
    best: Math.max(0, rankOutfits(wardrobe, s.ctx, [], undefined, KEEP_FEW)[0]?.score ?? 0),
  }));
  const owned = new Set(wardrobe.map((p) => `${p.kind}|${COLORS[p.color].family ?? p.color}`));

  return STAPLES.filter((s) => shopFor === "all" || s.for === "all" || s.for === shopFor)
    .filter((s) => !owned.has(`${s.kind}|${COLORS[s.color].family ?? s.color}`))
    .map((s) => {
      const piece: Piece = {
        id: "candidate",
        name: s.name,
        kind: s.kind,
        color: s.color,
        warmth: s.warmth ?? KINDS[s.kind].warmth,
        formality: s.formality ?? KINDS[s.kind].formality,
        waterproof: s.waterproof ?? false,
        pattern: s.pattern,
      };
      const combos = new Set<string>();
      let gain = 0;
      const improved: { label: string; delta: number; pieces: Piece[] }[] = [];
      for (const day of days) {
        const ranked = rankOutfits(wardrobe, day.ctx, [], piece, KEEP_FEW);
        for (const o of ranked) {
          if (o.score < GOOD_ENOUGH) break;
          // Swapping only the shoes or coat is not a new outfit, unless that is the piece being tried.
          const look = o.pieces.filter((p) => p === piece || !["shoes", "outer"].includes(slotOf(p)));
          combos.add(look.map((p) => p.id).sort().join());
        }
        const delta = (ranked[0]?.score ?? 0) - day.best;
        if (delta > 0.25) {
          gain += delta * day.weight;
          improved.push({ label: day.label, delta: delta * day.weight, pieces: ranked[0].pieces });
        }
      }
      improved.sort((a, b) => b.delta - a.delta);
      return {
        gain: gain * taste(s, shopper),
        gap: { name: s.name, kind: s.kind, color: s.color, newOutfits: combos.size, helps: improved.slice(0, 2).map((i) => i.label),
          wearWith: improved[0]?.pieces.filter((p) => p !== piece).map((p) => p.id) ?? [] },
      };
    })
    .filter((s) => s.gain > 0 && s.gap.newOutfits > 0)
    .sort((a, b) => b.gain - a.gain)
    .map((s) => s.gap);
}

/** The most useful additions, one per kind, so the list is not five versions of the same coat. */
export function findGaps(wardrobe: Piece[], shopper: Shopper, limit = 5): Gap[] {
  const kinds = new Set<Kind>();
  return rankGaps(wardrobe, shopper).filter((g) => !kinds.has(g.kind) && kinds.add(g.kind)).slice(0, limit);
}

/**
 * A different few each day. Everything useful is dealt out over up to a week, best first,
 * so every day gets one of the strongest and nothing comes back the day after.
 */
export function dealGaps<T extends { kind: Kind }>(ranked: T[], day: string, each = 3): T[] {
  const days: T[][] = Array.from({ length: Math.min(7, Math.max(1, Math.floor(ranked.length / each))) }, () => []);
  for (const gap of ranked) {
    const free = days.filter((d) => d.length < each && !d.some((g) => g.kind === gap.kind)).sort((a, b) => a.length - b.length);
    free[0]?.push(gap);
  }
  const some = days.filter((d) => d.length);
  return some[daysBetween("2026-01-01", day) % some.length] ?? [];
}
export const gapsOn = (day: string, wardrobe: Piece[], shopper: Shopper) => dealGaps(rankGaps(wardrobe, shopper), day);

/** Plain search pages, for when live products are unavailable. */
export function shopLinks(name: string, shopFor: "men" | "women" | "all") {
  const query = encodeURIComponent(shopFor === "all" ? name : `${shopFor}'s ${name}`);
  return [
    { store: "Google Shopping", url: `https://www.google.com/search?udm=28&q=${query}` },
    { store: "Nordstrom", url: `https://www.nordstrom.com/sr?keyword=${query}` },
    { store: "Second-hand on eBay", url: `https://www.ebay.com/sch/i.html?_nkw=${query}&LH_ItemCondition=3000` },
  ];
}
