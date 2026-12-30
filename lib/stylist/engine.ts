import { senseCost } from "./sense";
import { COLORS, KINDS, slotOf, type Kind, type Piece, type Slot } from "@/lib/wardrobe";

export interface DayContext {
  /** What the day feels like while you are out, in Celsius. */
  tempC: number;
  rain: boolean;
  snow?: boolean;
  /** Target formality, 1 (very casual) to 5 (formal). */
  formality: number;
  /** Extra cost for kinds that suit the occasion badly, such as jeans for a hike. */
  avoid?: Partial<Record<Kind, number>>;
  /** Someone who likes colour does not mind two at once. */
  colorful?: boolean;
  /** Garments turned down before, with how strongly to avoid each. */
  disliked?: Record<string, number>;
  /** Combinations turned down before. */
  clashes?: { ids: string[]; cost: number }[];
}

export interface WearRecord {
  daysAgo: number;
  garmentIds: string[];
}

export interface Outfit {
  pieces: Piece[];
  score: number;
}

/** Total torso warmth to aim for at a temperature. A T-shirt is 1, a sweater 3, a winter coat 5. */
const WARMTH_CURVE: [tempC: number, warmth: number][] = [
  [-10, 11], [0, 9.5], [5, 8], [10, 6.5], [15, 4.5], [20, 2.5], [25, 1.5], [30, 1],
];

export function targetWarmth(tempC: number): number {
  if (tempC <= WARMTH_CURVE[0][0]) return WARMTH_CURVE[0][1];
  for (let i = 1; i < WARMTH_CURVE.length; i++) {
    const [t1, w1] = WARMTH_CURVE[i];
    const [t0, w0] = WARMTH_CURVE[i - 1];
    if (tempC <= t1) return w0 + ((tempC - t0) / (t1 - t0)) * (w1 - w0);
  }
  return 1;
}

const TORSO: Slot[] = ["top", "dress", "layer", "outer"];

function formalityCost(piece: Piece, target: number): number {
  const gap = piece.formality - target;
  // Turning up underdressed is worse than turning up slightly smart.
  return gap < 0 ? gap * gap * 1.6 : gap * gap;
}

function weatherCost(piece: Piece, ctx: DayContext): number {
  let cost = (ctx.avoid?.[piece.kind] ?? 0) + (ctx.disliked?.[piece.id] ?? 0);
  if (piece.kind === "shorts" && ctx.tempC < 20) cost += (20 - ctx.tempC) * 0.6;
  if (["jeans", "trousers"].includes(piece.kind) && ctx.tempC > 26) cost += (ctx.tempC - 26) * 0.3;
  if (piece.kind === "coat" && ctx.tempC > 14) cost += (ctx.tempC - 14) * 0.5;
  if (piece.kind === "skirt" && ctx.tempC < 8) cost += 1.5;
  if (piece.kind === "sandals" && (ctx.tempC < 20 || ctx.rain)) cost += 5;
  if (piece.kind === "boots" && ctx.tempC > 24) cost += 3;
  const slot = slotOf(piece);
  if (ctx.snow && slot === "shoes" && piece.kind !== "boots") cost += piece.kind === "sandals" ? 8 : 2.5;
  if (ctx.rain && slot === "shoes" && !piece.waterproof) cost += piece.kind === "boots" ? 0.5 : 1.2;
  if (ctx.rain && slot === "outer" && !piece.waterproof) cost += 1.2;
  return cost;
}

/** Shoes, trousers and coats repeat without anyone noticing. Tops and dresses do not. */
const REPEAT_WEIGHT: Record<Slot, number> = {
  top: 5, dress: 6, layer: 2.5, bottom: 1.5, outer: 0.2, shoes: 0.4, accessory: 0, special: 0,
};

function repeatCost(piece: Piece, history: WearRecord[]): number {
  let cost = 0;
  for (const h of history) {
    if (h.daysAgo > 0 && h.garmentIds.includes(piece.id)) {
      cost += REPEAT_WEIGHT[slotOf(piece)] * Math.exp(-(h.daysAgo - 1) / 4);
    }
  }
  return cost;
}

export function colorCost(pieces: Piece[]): number {
  const families = new Set(pieces.map((p) => COLORS[p.color].family).filter((f) => f !== null));
  let cost = families.size <= 1 ? 0 : (families.size - 1) * 1.8;
  if (families.has("red") && families.has("green")) cost += 1.5;
  // One pattern is interesting. Two compete.
  const patterned = pieces.filter((p) => p.pattern && p.pattern !== "plain" && slotOf(p) !== "outer").length;
  if (patterned > 1) cost += (patterned - 1) * 2;
  const bottom = pieces.find((p) => slotOf(p) === "bottom");
  const top = pieces.find((p) => slotOf(p) === "top");
  const layer = pieces.find((p) => slotOf(p) === "layer");
  // The same colour head to toe reads as a uniform; denim on denim is the classic case.
  const visible = layer ?? top;
  if (bottom && visible && bottom.color === visible.color && bottom.color !== "black") cost += 1.4;
  return cost;
}

/** Pairings you have chosen before, outside the last few days, get a small nudge. */
function provenPairBonus(pieces: Piece[], history: WearRecord[]): number {
  const base = pieces.filter((p) => ["top", "dress", "bottom", "layer"].includes(slotOf(p))).map((p) => p.id);
  if (base.length < 2) return 0;
  const times = history.filter(
    (h) => h.daysAgo >= 7 && base.filter((id) => h.garmentIds.includes(id)).length >= 2,
  ).length;
  return Math.min(times, 3) * 0.4;
}

export function scoreOutfit(pieces: Piece[], ctx: DayContext, history: WearRecord[] = []): number {
  const slots = new Set(pieces.map(slotOf));
  const torso = pieces.filter((p) => TORSO.includes(slotOf(p))).reduce((sum, p) => sum + p.warmth, 0);
  const warmthGap = torso - targetWarmth(ctx.tempC);

  // Outerwear comes off at the door, so it cannot make a casual outfit look dressed up.
  const indoors = pieces.filter((p) => slotOf(p) !== "outer");
  const outer = pieces.find((p) => slotOf(p) === "outer");
  let cost = (indoors.reduce((sum, p) => sum + formalityCost(p, ctx.formality), 0) / indoors.length) * 2;
  if (outer) cost += formalityCost(outer, ctx.formality) * 0.25;
  cost += pieces.reduce((sum, p) => sum + weatherCost(p, ctx) + repeatCost(p, history), 0);
  cost += Math.abs(warmthGap) * (warmthGap < 0 ? 1.1 : 0.9);
  cost += colorCost(pieces) * (ctx.colorful ? 0.4 : 1);
  cost += senseCost(pieces);
  for (const clash of ctx.clashes ?? []) {
    if (clash.ids.every((id) => pieces.some((p) => p.id === id))) cost += clash.cost;
  }
  if (!slots.has("shoes")) cost += 2;
  if (ctx.rain && !pieces.some((p) => slotOf(p) === "outer")) cost += 1.5;
  return 10 - cost + provenPairBonus(pieces, history);
}

const KEEP: Record<Exclude<Slot, "accessory" | "special">, number> = {
  top: 9, dress: 6, bottom: 7, layer: 5, outer: 4, shoes: 5,
};
/** Enough to judge how useful a new piece would be, which means ranking hundreds of times. */
export const KEEP_FEW: typeof KEEP = { top: 5, dress: 3, bottom: 4, layer: 3, outer: 2, shoes: 3 };

/** Best few per slot on their own merits, so a 300-item wardrobe stays fast to combine. */
function shortlist(pieces: Piece[], slot: keyof typeof KEEP, ctx: DayContext, history: WearRecord[], keep: number): Piece[] {
  const solo = (p: Piece) => formalityCost(p, ctx.formality) + weatherCost(p, ctx) + repeatCost(p, history);
  return pieces
    .filter((p) => slotOf(p) === slot && p.everyday !== false)
    .map((p) => ({ p, cost: solo(p) }))
    .sort((a, b) => a.cost - b.cost)
    .slice(0, keep)
    .map(({ p }) => p);
}

export function rankOutfits(
  wardrobe: Piece[],
  ctx: DayContext,
  history: WearRecord[] = [],
  mustInclude?: Piece,
  keep = KEEP,
): Outfit[] {
  const pick = (slot: keyof typeof KEEP) =>
    mustInclude && slotOf(mustInclude) === slot ? [mustInclude] : shortlist(wardrobe, slot, ctx, history, keep[slot]);
  const optional = (slot: "layer" | "outer"): (Piece | null)[] =>
    mustInclude && slotOf(mustInclude) === slot ? [mustInclude] : [null, ...pick(slot)];

  const required = mustInclude ? slotOf(mustInclude) : null;
  const bases: Piece[][] = [];
  if (required !== "dress") for (const t of pick("top")) for (const b of pick("bottom")) bases.push([t, b]);
  if (required !== "top" && required !== "bottom") for (const d of pick("dress")) bases.push([d]);

  // No shoes is an honest gap. Sandals in winter are a bad idea.
  const shoes = pick("shoes").filter((p) => p === mustInclude || p.kind !== "sandals" || !(ctx.tempC < 14 || ctx.rain || ctx.snow));
  const outfits: Outfit[] = [];
  for (const base of bases)
    for (const layer of optional("layer"))
      for (const outer of optional("outer"))
        for (const shoe of shoes.length ? shoes : [null]) {
          const pieces = [...base, layer, outer, shoe].filter((p) => p !== null);
          outfits.push({ pieces, score: scoreOutfit(pieces, ctx, history) });
        }
  return outfits.sort((a, b) => b.score - a.score);
}

/** Below this an outfit is a compromise, and the app says so. */
export const GOOD_ENOUGH = 5;

const mainPieces = (o: Outfit) => o.pieces.filter((p) => ["top", "dress"].includes(slotOf(p))).map((p) => p.id);

/** How much of an outfit's look each piece makes up. A coat hides most of what is under it. */
function visible(o: Outfit): Map<Slot, number> {
  const has = (slot: Slot) => o.pieces.some((p) => slotOf(p) === slot);
  return new Map(o.pieces.map((p) => {
    const slot = slotOf(p);
    const share = slot === "outer" ? 4 : slot === "layer" ? (has("outer") ? 1.5 : 4) : slot === "top" ? (has("layer") ? 0.4 : has("outer") ? 1.5 : 4) : slot === "dress" ? 5 : slot === "bottom" ? 3 : 0.6;
    return [slot, share];
  }));
}

/** How alike two outfits look to someone across the room, from 0 to 1. */
export function likeness(a: Outfit, b: Outfit): number {
  const [va, vb] = [visible(a), visible(b)];
  let same = 0;
  for (const p of a.pieces) {
    const slot = slotOf(p);
    const q = b.pieces.find((x) => slotOf(x) === slot);
    if (!q) continue;
    // Two grey sweaters are different garments, but nearly the same outfit.
    const match = p.id === q.id ? 1 : p.kind === q.kind && p.color === q.color ? 0.7 : 0;
    same += match * Math.min(va.get(slot)!, vb.get(slot)!);
  }
  const total = (v: Map<Slot, number>) => [...v.values()].reduce((x, y) => x + y, 0);
  return same / Math.max(1, Math.min(total(va), total(vb)));
}

/** Above this, two outfits are the same idea twice. */
export const TOO_ALIKE = 0.3;
/** What looking the same costs, in points of score. A wholly repeated look is never worth offering. */
const DULL = 12;

const repeatsMain = (a: Outfit, b: Outfit) => mainPieces(a).some((id) => mainPieces(b).includes(id));

/** The best of these that looks clearly different from `first`, which matters more than a small gain in score. */
export function contrast<T extends Outfit>(first: Outfit, others: T[]): T | undefined {
  let best: T | undefined;
  let bestValue = -Infinity;
  for (const o of others) {
    if (repeatsMain(first, o)) continue;
    const value = o.score - likeness(first, o) * DULL;
    if (value > bestValue) [best, bestValue] = [o, value];
  }
  return best;
}

/** The best outfit, then the best one that is clearly different from it. */
export function suggest(wardrobe: Piece[], ctx: DayContext, history: WearRecord[] = []): Outfit[] {
  const ranked = rankOutfits(wardrobe, ctx, history);
  const second = ranked.length ? contrast(ranked[0], ranked) : undefined;
  return second ? [ranked[0], second] : ranked.slice(0, 1);
}

/** A varied shortlist for a second opinion: good outfits first, without many near-copies. */
export function shortlistOutfits(ranked: Outfit[], count = 12): Outfit[] {
  const pool = ranked.map((o) => ({ o, dull: 0 }));
  const chosen: Outfit[] = [];
  while (chosen.length < count && pool.length) {
    let at = 0;
    pool.forEach(({ o, dull }, i) => { if (o.score - dull > pool[at].o.score - pool[at].dull) at = i; });
    const [{ o }] = pool.splice(at, 1);
    chosen.push(o);
    for (const rest of pool) rest.dull = Math.max(rest.dull, likeness(o, rest.o) * 6 + (repeatsMain(o, rest.o) ? 1 : 0));
  }
  return chosen;
}

/** Other outfits good enough to land on by chance, besides those already on offer. */
export function surprises(wardrobe: Piece[], ctx: DayContext, history: WearRecord[], offered: Outfit[]): Outfit[] {
  const ranked = rankOutfits(wardrobe, ctx, history);
  const floor = Math.max(GOOD_ENOUGH - 3, (ranked[0]?.score ?? 0) - 5);
  return shortlistOutfits(ranked, 16).filter((o) => o.score >= floor && offered.every((x) => likeness(x, o) < 0.95));
}

/** Plain-language reasons, each one derived from the numbers that drove the score. */
/** `forecast` is whether the weather is known rather than assumed. */
export function explain(outfit: Outfit, ctx: DayContext, history: WearRecord[], forecast = true): string[] {
  const { pieces } = outfit;
  const reasons: string[] = [];
  const torso = pieces.filter((p) => TORSO.includes(slotOf(p))).reduce((sum, p) => sum + p.warmth, 0);
  const gap = torso - targetWarmth(ctx.tempC);
  if (!forecast) { /* Nothing honest to say about warmth. */ }
  else if (gap < -1.5) reasons.push("Lighter than the weather calls for. It is the closest your wardrobe gets.");
  else if (gap > 1.5) reasons.push("On the warm side. Take a layer off indoors.");
  else reasons.push("Warm enough for the day without overheating.");

  if (ctx.rain) {
    const dry = pieces.filter((p) => p.waterproof);
    reasons.push(dry.length ? `Ready for rain: ${dry.map((p) => p.name.toLowerCase()).join(" and ")}.` : "Rain is likely and nothing here is waterproof.");
  }

  const least = pieces.reduce((a, b) => (a.formality < b.formality ? a : b));
  if (ctx.formality - least.formality >= 1.5) reasons.push(`The ${least.name.toLowerCase()} is less dressy than the day asks for.`);

  const main = pieces.find((p) => ["top", "dress"].includes(slotOf(p)));
  if (main && history.length) {
    const last = history.filter((h) => h.daysAgo > 0 && h.garmentIds.includes(main.id)).map((h) => h.daysAgo);
    const name = KINDS[main.kind].label.toLowerCase();
    if (!last.length) reasons.push(`You haven't logged wearing this ${name} yet.`);
    else {
      const days = Math.min(...last);
      reasons.push(`You last wore this ${name} ${days === 1 ? "the day before" : `${days} days earlier`}.`);
    }
  }
  return reasons;
}
