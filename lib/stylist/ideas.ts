import type { Piece } from "@/lib/wardrobe";
import { GOOD_ENOUGH, KEEP_FEW, likeness, rankOutfits, shortlistOutfits, type DayContext, type Outfit } from "./engine";

/** Enough for variety, and quick enough for every visit to a page. */
const KEEP_SOME: typeof KEEP_FEW = { top: 7, dress: 4, bottom: 5, layer: 3, outer: 3, shoes: 3 };

/**
 * Outfits to show on the figure one after another, for the same weather but from casual to smart.
 * Each is as unlike the one before it as the wardrobe allows.
 */
export function ideas(wardrobe: Piece[], weather: Pick<DayContext, "tempC" | "rain" | "snow">): Outfit[] {
  const seen = new Map<string, Outfit>();
  const add = (o: Outfit) => { const key = o.pieces.map((p) => p.id).sort().join(); if (!seen.has(key)) seen.set(key, o); };
  const ranked = [3, 2, 4].map((formality) => rankOutfits(wardrobe, { ...weather, formality }, [], undefined, KEEP_SOME));
  for (const r of ranked) {
    const floor = Math.max(GOOD_ENOUGH - 3, (r[0]?.score ?? 0) - 5);
    shortlistOutfits(r.filter((o) => o.score >= floor), 8).forEach(add);
  }
  // A small wardrobe may have nothing that good twice. Its next best still beats the same thing again.
  if (seen.size < 2) ranked[0].slice(0, 3).forEach(add);

  const [first, ...left] = seen.values();
  const order = first ? [first] : [];
  while (left.length) {
    const last = order.at(-1)!;
    let next = 0;
    left.forEach((o, i) => { if (likeness(last, o) < likeness(last, left[next])) next = i; });
    order.push(...left.splice(next, 1));
  }
  return order;
}
