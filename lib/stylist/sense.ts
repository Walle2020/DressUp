import { slotOf, type Kind, type Piece } from "@/lib/wardrobe";

// Things anyone would know at a glance, kept as rules so they hold even when no AI is available.

/** Footwear made for one activity. scripts and migrations use the same list. */
const SPORT_SHOE = /\b(cycling|cleats?|spin|peloton|golf|soccer|football|rugby|baseball|climbing|bowling|skat(e|ing)|spikes|ski|snowboard|wrestling|ballet|tap)\b/i;

export const isSportShoe = (p: { kind: Kind; name: string; brand?: string | null; product?: string | null }) =>
  slotOf(p) === "shoes" && SPORT_SHOE.test([p.name, p.brand, p.product].join(" "));

export const isHighNeck = (p: { kind: Kind; name: string }) =>
  ["top", "layer"].includes(slotOf(p)) && /\b(turtle|roll|mock|polo|funnel)[- ]?neck/i.test(p.name);

const COLLARED: Kind[] = ["shirt", "polo", "blouse"];

/** Extra cost for combinations that look wrong whatever the weather or occasion. */
export function senseCost(pieces: Piece[]): number {
  const find = (slot: ReturnType<typeof slotOf>) => pieces.find((p) => slotOf(p) === slot);
  const [top, layer, outer, bottom, shoes] = [find("top"), find("layer"), find("outer"), find("bottom"), find("shoes")];
  let cost = 0;
  if (layer && top) {
    // A roll neck goes over a T-shirt, not over a collar or another roll neck.
    if (isHighNeck(layer) && (COLLARED.includes(top.kind) || isHighNeck(top))) cost += 6;
    if (layer.kind === "hoodie" && COLLARED.includes(top.kind)) cost += 2.5;
  }
  if (layer?.kind === "hoodie" && (find("dress") || shoes?.kind === "shoes")) cost += 2.5;
  if (bottom?.kind === "shorts") {
    if (outer?.kind === "coat") cost += 5;
    if (layer?.kind === "blazer") cost += 4;
    if (shoes?.kind === "shoes" || shoes?.kind === "boots") cost += 3;
  }
  if (shoes?.kind === "sandals" && (outer?.kind === "coat" || (layer && layer.warmth >= 3))) cost += 4;
  return cost;
}
