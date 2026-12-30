import { slotOf, type Piece } from "@/lib/wardrobe";
import { onTop } from "@/lib/zones";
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

/** From here up, a shirt alone is enough indoors. Below it, a coat only comes off if there is something warm underneath. */
const SHIRT_WEATHER = 12;

/** `over` is the coat or jacket that goes with it outdoors, where the figure is shown without. */
export interface Look { pieces: Piece[]; over?: Piece }

/** One from each group in turn, until no more than `stopAt` groups have any left. */
function inTurn<T>(groups: T[][], stopAt = 0): T[] {
  const order: T[] = [];
  for (let round = 0; groups.filter((g) => g.length > round).length > stopAt; round++) order.push(...groups.flatMap((g) => g.slice(round, round + 1)));
  return order;
}

/**
 * Outfits for the figure, all chosen for the weather. On a cold day every one of them has a coat, so some are
 * shown as they look indoors, with the coat off. What shows on top is a different kind of thing each time, and
 * a different piece from the last of its kind.
 */
export function looks(wardrobe: Piece[], weather: Pick<DayContext, "tempC" | "rain" | "snow">): Look[] {
  const seen = new Map<string, Look>();
  const add = (look: Look) => { const key = look.pieces.map((p) => p.id).sort().join(); if (!seen.has(key)) seen.set(key, look); };
  const out = ideas(wardrobe, weather).map((o) => o.pieces);
  for (const pieces of out) add({ pieces });
  for (const pieces of out) {
    const over = pieces.find((p) => slotOf(p) === "outer");
    if (over && (weather.tempC >= SHIRT_WEATHER || pieces.some((p) => slotOf(p) === "layer"))) add({ pieces: pieces.filter((p) => p !== over), over });
  }
  const groups = [...Map.groupBy(seen.values(), (look) => onTop(look.pieces))]
    .map(([slot, all]) => inTurn([...Map.groupBy(all, (look) => look.pieces.find((p) => slotOf(p) === slot)?.id).values()]))
    .sort((a, b) => b.length - a.length);
  // The biggest group starts every round and never ends one, so no two neighbours match, not even going round again.
  return groups.length < 2 ? groups.flat() : inTurn(groups, 1);
}
