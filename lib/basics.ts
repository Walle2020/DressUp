import type { Color, Kind } from "./wardrobe";

export interface Basic {
  name: string;
  kind: Kind;
  color: Color;
  formality?: number;
  warmth?: number;
  waterproof?: boolean;
  for?: "men" | "women";
}

/**
 * Common clothes to tick off by sight. Shoes come first: outfits need them, and people
 * often buy them in shops, so receipts miss them.
 */
export const BASICS: [group: string, items: Basic[]][] = [
  ["Shoes", [
    { name: "White sneakers", kind: "sneakers", color: "white", formality: 2 },
    { name: "Black sneakers", kind: "sneakers", color: "black", formality: 2 },
    { name: "Running shoes", kind: "sneakers", color: "grey", formality: 1 },
    { name: "Brown leather shoes", kind: "shoes", color: "brown", formality: 3.5 },
    { name: "Black dress shoes", kind: "shoes", color: "black", formality: 4.5 },
    { name: "Black heels", kind: "shoes", color: "black", formality: 4.5, for: "women" },
    { name: "Beige flats", kind: "shoes", color: "beige", formality: 3, for: "women" },
    { name: "Brown boots", kind: "boots", color: "brown" },
    { name: "Black boots", kind: "boots", color: "black" },
    { name: "Brown sandals", kind: "sandals", color: "brown" },
  ]],
  ["Bottoms", [
    { name: "Blue jeans", kind: "jeans", color: "denim", formality: 2 },
    { name: "Black jeans", kind: "jeans", color: "black", formality: 2.5 },
    { name: "Beige chinos", kind: "trousers", color: "beige" },
    { name: "Navy chinos", kind: "trousers", color: "navy" },
    { name: "Olive chinos", kind: "trousers", color: "olive", formality: 2.5 },
    { name: "Grey tailored trousers", kind: "trousers", color: "grey", formality: 4 },
    { name: "Black tailored trousers", kind: "trousers", color: "black", formality: 4 },
    { name: "Navy shorts", kind: "shorts", color: "navy", formality: 1.5 },
    { name: "Black midi skirt", kind: "skirt", color: "black", for: "women" },
    { name: "Denim skirt", kind: "skirt", color: "denim", formality: 2, for: "women" },
  ]],
  ["Tops", [
    { name: "White T-shirt", kind: "tshirt", color: "white" },
    { name: "Black T-shirt", kind: "tshirt", color: "black" },
    { name: "Grey T-shirt", kind: "tshirt", color: "grey" },
    { name: "Navy T-shirt", kind: "tshirt", color: "navy" },
    { name: "White shirt", kind: "shirt", color: "white", formality: 3.5 },
    { name: "Light blue shirt", kind: "shirt", color: "light blue", formality: 3.5 },
    { name: "Denim shirt", kind: "shirt", color: "denim", formality: 2 },
    { name: "Navy polo", kind: "polo", color: "navy", for: "men" },
    { name: "White blouse", kind: "blouse", color: "white", formality: 3.5, for: "women" },
    { name: "Cream silk blouse", kind: "blouse", color: "cream", formality: 3.5, for: "women" },
    { name: "Black dress", kind: "dress", color: "black", formality: 4, for: "women" },
    { name: "Summer dress", kind: "dress", color: "light blue", formality: 2.5, warmth: 1, for: "women" },
  ]],
  ["Layers and coats", [
    { name: "Navy sweater", kind: "sweater", color: "navy" },
    { name: "Grey sweater", kind: "sweater", color: "grey" },
    { name: "Cream sweater", kind: "sweater", color: "cream", formality: 2.5 },
    { name: "Black cardigan", kind: "cardigan", color: "black", for: "women" },
    { name: "Grey hoodie", kind: "hoodie", color: "grey" },
    { name: "Navy blazer", kind: "blazer", color: "navy" },
    { name: "Denim jacket", kind: "jacket", color: "denim" },
    { name: "Black puffer jacket", kind: "coat", color: "black", formality: 2 },
    { name: "Grey wool coat", kind: "coat", color: "grey" },
    { name: "Camel wool coat", kind: "coat", color: "beige" },
    { name: "Black raincoat", kind: "raincoat", color: "black", waterproof: true },
  ]],
];

export const basicsFor = (shopFor: "men" | "women" | "all") =>
  BASICS.map(([group, items]) => [group, items.filter((b) => !b.for || shopFor === "all" || b.for === shopFor)] as const);
