import { KIND_KEYS, KINDS, slotOf, type Kind, type Piece, type Slot } from "./wardrobe";

/** The parts of a person that clothes are kept by, from the outside in and the top down. */
export const ZONES = {
  accessory: { label: "Accessories", title: "Accessories" },
  outer: { label: "Coats", title: "Coats and jackets" },
  layer: { label: "Sweaters", title: "Sweaters and blazers" },
  top: { label: "Shirts", title: "Shirts and T-shirts" },
  dress: { label: "Dresses", title: "Dresses" },
  bottom: { label: "Bottoms", title: "Bottoms" },
  shoes: { label: "Shoes", title: "Shoes" },
  special: { label: "Other", title: "Sport, swim, snow and slippers" },
} as const satisfies Record<Slot, { label: string; title: string }>;
export const ZONE_KEYS = Object.keys(ZONES) as Slot[];

/** Layers over the chest, outermost first. To reach one, everything before it comes off. */
const LAYERS: Slot[] = ["outer", "layer", "top"];

/** Clothes for one purpose are kept apart, wherever they are worn. */
export const zoneOf = (p: Piece): Slot => (p.everyday === false ? "special" : slotOf(p));
/** Whether the figure can wear it. */
export const canTryOn = (p: Piece) => !["accessory", "special"].includes(zoneOf(p));

/** What has to come off to see this part. */
export const offFor = (zone: Slot): Slot[] => (zone === "dress" ? ["outer", "layer"] : LAYERS.slice(0, Math.max(0, LAYERS.indexOf(zone))));

/** What shows on top: the first of these that is worn. */
const ON_TOP: Slot[] = ["outer", "layer", "dress", "top"];
export const onTop = (worn: Piece[]) => ON_TOP.find((slot) => worn.some((p) => slotOf(p) === slot));

/** Tapping a layer that is already chosen goes to the one beneath it, and from the last back to the first. */
export function tapped(slot: Slot, current: Slot, worn: Slot[]): Slot {
  if (slot !== current) return slot;
  const here = LAYERS.filter((l) => worn.includes(l));
  const at = here.indexOf(slot);
  return at < 0 ? slot : here[(at + 1) % here.length];
}

/** Puts a piece on in place of whatever was there, or takes it off if it is already on. */
export function putOn<T extends Piece>(worn: T[], piece: T): T[] {
  if (worn.some((p) => p.id === piece.id)) return worn.filter((p) => p.id !== piece.id);
  const slot = slotOf(piece);
  const clash: Slot[] = slot === "dress" ? ["dress", "top", "bottom"] : slot === "top" || slot === "bottom" ? [slot, "dress"] : [slot];
  return [...worn.filter((p) => !clash.includes(slotOf(p))), piece];
}

const PLURAL: Partial<Record<Kind, string>> = {
  tshirt: "T-shirts", polo: "Polos", shirt: "Button-down shirts", blouse: "Blouses", sweater: "Sweaters", cardigan: "Cardigans", hoodie: "Hoodies and sweatshirts", blazer: "Blazers",
  jacket: "Jackets", coat: "Coats", raincoat: "Raincoats", jeans: "Jeans", trousers: "Trousers", shorts: "Shorts", skirt: "Skirts", dress: "Dresses",
  sneakers: "Sneakers", shoes: "Dress shoes", boots: "Boots", sandals: "Sandals",
};
export const plural = (kind: Kind) => PLURAL[kind] ?? KINDS[kind].label;
/** The kinds among these pieces, in the usual order, with how many there are of each. */
export const kindsIn = (pieces: Piece[]) => KIND_KEYS.flatMap((kind) => {
  const n = pieces.filter((p) => p.kind === kind).length;
  return n ? [{ kind, n }] : [];
});
