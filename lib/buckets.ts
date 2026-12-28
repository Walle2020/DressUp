import { COLOR_KEYS, FORMALITY_LABELS, KIND_KEYS, slotOf, type Color, type Kind, type Piece, type Slot } from "./wardrobe";

export const VIEWS = { type: "Type", color: "Color", style: "Style", season: "Season" } as const;
export type View = keyof typeof VIEWS;
export const isView = (v: unknown): v is View => typeof v === "string" && Object.hasOwn(VIEWS, v);

export interface Bucket<T> { key: string; title: string; items: T[] }

const TYPES: Record<Slot, string> = {
  top: "Tops", dress: "Dresses", layer: "Layers", bottom: "Bottoms",
  outer: "Coats and jackets", shoes: "Shoes", accessory: "Accessories", special: "Swim, snow and slippers",
};
const PLURALS: Record<Kind, string> = {
  tshirt: "T-shirts", polo: "Polos", shirt: "Shirts", blouse: "Blouses", sweater: "Sweaters", cardigan: "Cardigans",
  hoodie: "Hoodies and sweatshirts", blazer: "Blazers", jacket: "Jackets", coat: "Coats", raincoat: "Raincoats", jeans: "Jeans",
  trousers: "Trousers", shorts: "Shorts", skirt: "Skirts", dress: "Dresses", sneakers: "Sneakers", shoes: "Dress shoes",
  boots: "Boots", sandals: "Sandals", accessory: "Accessories", swimwear: "Swimwear", snow: "Ski and snow wear", slippers: "Slippers",
};
/** Near shades share a group, or a small wardrobe would be a page of single items. */
const SHADES: Record<string, [title: string, colors: Color[]]> = {
  black: ["Black", ["black"]],
  grey: ["Grey", ["grey"]],
  white: ["White and cream", ["white", "cream"]],
  brown: ["Beige and brown", ["beige", "brown"]],
  blue: ["Navy and blue", ["navy", "denim", "blue", "light blue"]],
  green: ["Green and olive", ["green", "olive"]],
  red: ["Red and pink", ["burgundy", "red", "pink"]],
  purple: ["Purple", ["purple"]],
  yellow: ["Yellow and orange", ["yellow", "orange"]],
  multicolor: ["Multicolor", ["multicolor"]],
};
const SEASONS = { hot: "Hot weather", mild: "Mild weather", cold: "Cold weather", any: "Any weather" };

function seasonOf(p: Piece): keyof typeof SEASONS {
  if (slotOf(p) === "accessory") return "any";
  if (p.warmth >= 3) return "cold";
  // Ordinary shoes are light, but nobody saves them for a heatwave.
  return p.warmth < (slotOf(p) === "shoes" ? 1 : 1.5) ? "hot" : "mild";
}

const styleOf = (p: Piece) => String(Math.min(5, Math.max(1, Math.round(p.formality))));

const RULES: Record<View, { titles: [key: string, title: string][]; keyOf: (p: Piece) => string }> = {
  type: { titles: Object.entries(TYPES), keyOf: slotOf },
  color: {
    titles: Object.entries(SHADES).map(([key, [title]]) => [key, title]),
    keyOf: (p) => Object.keys(SHADES).find((key) => SHADES[key][1].includes(p.color))!,
  },
  style: { titles: Object.entries(FORMALITY_LABELS), keyOf: styleOf },
  season: { titles: Object.entries(SEASONS), keyOf: seasonOf },
};

function group<T extends Piece>(pieces: T[], titles: [string, string][], keyOf: (p: Piece) => string): Bucket<T>[] {
  // Within a group, like sits beside like.
  const sorted = [...pieces].sort((a, b) =>
    KIND_KEYS.indexOf(a.kind) - KIND_KEYS.indexOf(b.kind) || COLOR_KEYS.indexOf(a.color) - COLOR_KEYS.indexOf(b.color) || a.name.localeCompare(b.name));
  return titles.map(([key, title]) => ({ key, title, items: sorted.filter((p) => keyOf(p) === key) })).filter((b) => b.items.length > 0);
}

/** Sorts clothes into groups. Every piece lands in exactly one, and empty groups are left out. */
export const bucketsOf = <T extends Piece>(pieces: T[], view: View) => group(pieces, RULES[view].titles, RULES[view].keyOf);

/** The finer split inside one type: T-shirts apart from polos. */
export const kindsOf = <T extends Piece>(pieces: T[]) => group(pieces, Object.entries(PLURALS), (p) => p.kind);
