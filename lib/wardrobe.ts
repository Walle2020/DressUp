// The vocabulary shared by the database, the AI extractor, the stylist and the UI.

export const KINDS = {
  tshirt: { label: "T-shirt", slot: "top", warmth: 1, formality: 1 },
  polo: { label: "Polo", slot: "top", warmth: 1, formality: 2 },
  shirt: { label: "Shirt", slot: "top", warmth: 1.5, formality: 3 },
  blouse: { label: "Blouse", slot: "top", warmth: 1, formality: 3 },
  sweater: { label: "Sweater", slot: "layer", warmth: 3, formality: 3 },
  cardigan: { label: "Cardigan", slot: "layer", warmth: 2.5, formality: 3 },
  hoodie: { label: "Hoodie or sweatshirt", slot: "layer", warmth: 3, formality: 1 },
  blazer: { label: "Blazer", slot: "layer", warmth: 2, formality: 4 },
  jacket: { label: "Jacket", slot: "outer", warmth: 3, formality: 2 },
  coat: { label: "Coat", slot: "outer", warmth: 5, formality: 4 },
  raincoat: { label: "Raincoat", slot: "outer", warmth: 2, formality: 3 },
  jeans: { label: "Jeans", slot: "bottom", warmth: 2, formality: 2 },
  trousers: { label: "Trousers", slot: "bottom", warmth: 2, formality: 3 },
  shorts: { label: "Shorts", slot: "bottom", warmth: 0, formality: 1 },
  skirt: { label: "Skirt", slot: "bottom", warmth: 1, formality: 3 },
  dress: { label: "Dress", slot: "dress", warmth: 1.5, formality: 3 },
  sneakers: { label: "Sneakers", slot: "shoes", warmth: 1, formality: 1.5 },
  shoes: { label: "Dress shoes", slot: "shoes", warmth: 1, formality: 4 },
  boots: { label: "Boots", slot: "shoes", warmth: 3, formality: 3 },
  sandals: { label: "Sandals", slot: "shoes", warmth: 0, formality: 1 },
  accessory: { label: "Accessory", slot: "accessory", warmth: 0, formality: 3 },
  // Owned, but never part of a daily outfit.
  swimwear: { label: "Swimwear", slot: "special", warmth: 0, formality: 1 },
  snow: { label: "Ski and snow wear", slot: "special", warmth: 4, formality: 1 },
  slippers: { label: "Slippers", slot: "special", warmth: 2, formality: 1 },
} as const;

export type Kind = keyof typeof KINDS;
export type Slot = (typeof KINDS)[Kind]["slot"];
export const KIND_KEYS = Object.keys(KINDS) as [Kind, ...Kind[]];

// `family` null means a neutral, which goes with anything.
export const COLORS = {
  black: { hex: "#26262b", family: null },
  white: { hex: "#f7f7f4", family: null },
  cream: { hex: "#ece2cc", family: null },
  grey: { hex: "#8f949c", family: null },
  navy: { hex: "#27375a", family: null },
  denim: { hex: "#56759c", family: null },
  beige: { hex: "#cbb491", family: null },
  brown: { hex: "#74503a", family: null },
  "light blue": { hex: "#a9c6e2", family: "blue" },
  blue: { hex: "#3667b0", family: "blue" },
  green: { hex: "#3f7a55", family: "green" },
  olive: { hex: "#6d6f45", family: "green" },
  burgundy: { hex: "#702b3c", family: "red" },
  red: { hex: "#bf3a37", family: "red" },
  pink: { hex: "#e3a6b4", family: "red" },
  purple: { hex: "#75589a", family: "purple" },
  yellow: { hex: "#e6bd45", family: "yellow" },
  orange: { hex: "#d47a35", family: "yellow" },
  multicolor: { hex: "#a88b9d", family: "multicolor" },
} as const satisfies Record<string, { hex: string; family: string | null }>;

export type Color = keyof typeof COLORS;
export const COLOR_KEYS = Object.keys(COLORS) as [Color, ...Color[]];

export const PATTERNS = { plain: "Plain", striped: "Striped", checked: "Checked", floral: "Floral", graphic: "Graphic print" } as const;
export type Pattern = keyof typeof PATTERNS;
export const PATTERN_KEYS = Object.keys(PATTERNS) as [Pattern, ...Pattern[]];

export const FORMALITY_LABELS: Record<number, string> = {
  1: "Very casual",
  2: "Casual",
  3: "Smart casual",
  4: "Business",
  5: "Formal",
};

/** The part of a garment that the stylist reasons about. */
export interface Piece {
  id: string;
  name: string;
  kind: Kind;
  color: Color;
  warmth: number;
  formality: number;
  waterproof: boolean;
  pattern?: Pattern;
  /** False for clothes with one purpose, such as cycling shoes. They are kept, but never suggested. */
  everyday?: boolean;
  /** The actual shade, when it is known more closely than `color`. */
  hex?: string | null;
}

export const isHex = (v: unknown): v is string => typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v);

export const slotOf = (p: { kind: Kind }): Slot => KINDS[p.kind].slot;

export const isKind = (v: unknown): v is Kind => typeof v === "string" && Object.hasOwn(KINDS, v);
export const isPattern = (v: unknown): v is Pattern => typeof v === "string" && Object.hasOwn(PATTERNS, v);
export const isColor = (v: unknown): v is Color => typeof v === "string" && Object.hasOwn(COLORS, v);
