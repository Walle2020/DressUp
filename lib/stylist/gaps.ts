import { COLORS, KINDS, slotOf, type Color, type Kind, type Piece } from "@/lib/wardrobe";
import { GOOD_ENOUGH, rankOutfits, type DayContext } from "./engine";

interface Staple {
  name: string;
  kind: Kind;
  color: Color;
  warmth?: number;
  formality?: number;
  waterproof?: boolean;
  for: "men" | "women" | "all";
}

const STAPLES: Staple[] = [
  { name: "White T-shirt", kind: "tshirt", color: "white", for: "all" },
  { name: "Navy T-shirt", kind: "tshirt", color: "navy", for: "all" },
  { name: "White button-down shirt", kind: "shirt", color: "white", formality: 3.5, for: "all" },
  { name: "Light blue Oxford shirt", kind: "shirt", color: "light blue", for: "all" },
  { name: "Navy polo", kind: "polo", color: "navy", for: "men" },
  { name: "Cream silk blouse", kind: "blouse", color: "cream", formality: 3.5, for: "women" },
  { name: "Grey merino sweater", kind: "sweater", color: "grey", for: "all" },
  { name: "Navy crewneck sweater", kind: "sweater", color: "navy", for: "all" },
  { name: "Navy blazer", kind: "blazer", color: "navy", for: "all" },
  { name: "Olive field jacket", kind: "jacket", color: "olive", for: "all" },
  { name: "Waterproof shell in black", kind: "raincoat", color: "black", waterproof: true, for: "all" },
  { name: "Beige trench coat", kind: "raincoat", color: "beige", formality: 4, waterproof: true, for: "all" },
  { name: "Charcoal wool coat", kind: "coat", color: "grey", for: "all" },
  { name: "Dark straight-leg jeans", kind: "jeans", color: "denim", formality: 2.5, for: "all" },
  { name: "Beige chinos", kind: "trousers", color: "beige", for: "all" },
  { name: "Grey wool trousers", kind: "trousers", color: "grey", formality: 4, for: "all" },
  { name: "Navy shorts", kind: "shorts", color: "navy", for: "all" },
  { name: "Black midi skirt", kind: "skirt", color: "black", for: "women" },
  { name: "Navy midi dress", kind: "dress", color: "navy", formality: 3.5, for: "women" },
  { name: "White leather sneakers", kind: "sneakers", color: "white", formality: 2, for: "all" },
  { name: "Brown leather loafers", kind: "shoes", color: "brown", formality: 3.5, for: "all" },
  { name: "Black dress shoes", kind: "shoes", color: "black", formality: 4.5, for: "all" },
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
  /** Distinct outfits using this piece that work in at least one kind of day. */
  newOutfits: number;
  /** The kinds of day it improves most, most improved first. */
  helps: string[];
}

/** Tries each staple against the wardrobe and keeps the ones that improve real days. */
export function findGaps(wardrobe: Piece[], workFormality: number, shopFor: "men" | "women" | "all", limit = 5): Gap[] {
  const days = scenarios(workFormality).map((s) => ({
    ...s,
    best: Math.max(0, rankOutfits(wardrobe, s.ctx)[0]?.score ?? 0),
  }));
  const owned = new Set(wardrobe.map((p) => `${p.kind}|${COLORS[p.color].family ?? p.color}`));

  const scored = STAPLES.filter((s) => shopFor === "all" || s.for === "all" || s.for === shopFor)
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
      };
      const combos = new Set<string>();
      let gain = 0;
      const improved: { label: string; delta: number }[] = [];
      for (const day of days) {
        const ranked = rankOutfits(wardrobe, day.ctx, [], piece);
        for (const o of ranked) {
          if (o.score < GOOD_ENOUGH) break;
          // Swapping only the shoes or coat is not a new outfit, unless that is the piece being tried.
          const look = o.pieces.filter((p) => p === piece || !["shoes", "outer"].includes(slotOf(p)));
          combos.add(look.map((p) => p.id).sort().join());
        }
        const delta = (ranked[0]?.score ?? 0) - day.best;
        if (delta > 0.25) {
          gain += delta * day.weight;
          improved.push({ label: day.label, delta: delta * day.weight });
        }
      }
      improved.sort((a, b) => b.delta - a.delta);
      return {
        gain,
        gap: { name: s.name, kind: s.kind, color: s.color, newOutfits: combos.size, helps: improved.slice(0, 2).map((i) => i.label) },
      };
    })
    .filter((s) => s.gain > 0 && s.gap.newOutfits > 0)
    .sort((a, b) => b.gain - a.gain);

  // One suggestion per kind, so the list is not five versions of the same coat.
  const kinds = new Set<Kind>();
  return scored
    .filter(({ gap }) => !kinds.has(gap.kind) && kinds.add(gap.kind))
    .slice(0, limit)
    .map((s) => s.gap);
}

/** Search pages, not product picks: DressUp does not have a product feed yet. */
export function shopLinks(name: string, shopFor: "men" | "women" | "all") {
  const query = encodeURIComponent(shopFor === "all" ? name : `${shopFor}'s ${name}`);
  return [
    { store: "Google Shopping", url: `https://www.google.com/search?udm=28&q=${query}` },
    { store: "Nordstrom", url: `https://www.nordstrom.com/sr?keyword=${query}` },
    { store: "Second-hand on eBay", url: `https://www.ebay.com/sch/i.html?_nkw=${query}&LH_ItemCondition=3000` },
  ];
}
