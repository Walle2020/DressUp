import type { Color, Kind } from "./wardrobe";

export const SAMPLE: { name: string; brand?: string; kind: Kind; color: Color; formality?: number; warmth?: number; waterproof?: boolean }[] = [
  { name: "White Oxford shirt", kind: "shirt", color: "white" },
  { name: "Light blue poplin shirt", kind: "shirt", color: "light blue", formality: 3.5 },
  { name: "Olive linen shirt", kind: "shirt", color: "olive", formality: 2 },
  { name: "Grey T-shirt", kind: "tshirt", color: "grey" },
  { name: "Burgundy T-shirt", kind: "tshirt", color: "burgundy" },
  { name: "Navy polo", kind: "polo", color: "navy" },
  { name: "Navy merino sweater", kind: "sweater", color: "navy" },
  { name: "Cream cable sweater", kind: "sweater", color: "cream", formality: 2.5 },
  { name: "Grey hoodie", kind: "hoodie", color: "grey" },
  { name: "Denim jacket", kind: "jacket", color: "denim" },
  { name: "Camel wool coat", kind: "coat", color: "beige" },
  { name: "Dark jeans", kind: "jeans", color: "denim", formality: 2.5 },
  { name: "Black jeans", kind: "jeans", color: "black", formality: 2.5 },
  { name: "Beige chinos", kind: "trousers", color: "beige" },
  { name: "Navy shorts", kind: "shorts", color: "navy" },
  { name: "White sneakers", kind: "sneakers", color: "white", formality: 2 },
  { name: "Brown Chelsea boots", kind: "boots", color: "brown" },
];
