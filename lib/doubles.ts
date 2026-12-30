import { formOf } from "./accessories";
import type { Color, Kind, Pattern } from "./wardrobe";

// Finds clothes that may be in the wardrobe twice, once from a receipt and once from a photo. Pure, so it can be tested.
// What is certain is joined on the way in. This is for the rest, which only the owner can settle.

export interface Owned {
  id: string;
  name: string;
  brand: string | null;
  kind: Kind;
  color: Color;
  pattern: Pattern;
  source: string;
  returnedOn: string | null;
  apart: string[];
  createdAt: Date;
}

export interface Doubt<T> { piece: T; candidates: T[] }

/** How much each source knows. A receipt has the brand and date, a ticked basic only a type and color, a photo not even whose it is. */
const knows = (g: Owned) => ({ gmail: 2, receipt: 2, manual: 1, photo: 0 })[g.source] ?? -1;

/** Photos read together were told apart by the reader. Longer apart than this, they come from another visit. */
const ANOTHER_VISIT = 30 * 60_000;
/** Both show the real thing, so they should agree on type and color. */
const laterPhoto = (piece: Owned, g: Owned) => piece.kind === g.kind && piece.color === g.color && piece.source === "photo" && g.source === "photo" && piece.createdAt.getTime() - g.createdAt.getTime() > ANOTHER_VISIT;

/** Shades a lamp or a shop's own wording often swaps. */
const COLOR_MIXUPS: Color[][] = [["black", "navy"], ["black", "grey"], ["navy", "blue"], ["blue", "denim"], ["denim", "light blue"], ["blue", "light blue"], ["white", "cream"], ["cream", "beige"], ["beige", "brown"], ["olive", "green"], ["olive", "brown"], ["burgundy", "red"]];
/** Types a photo and a shop often name differently. */
const KIND_MIXUPS: Kind[][] = [["shirt", "blouse"], ["jacket", "coat"], ["jacket", "raincoat"], ["coat", "raincoat"], ["jacket", "blazer"], ["sweater", "cardigan"], ["sweater", "hoodie"], ["jeans", "trousers"], ["sneakers", "shoes"], ["shoes", "boots"]];
const mixup = <T,>(pairs: T[][], a: T, b: T) => pairs.some((p) => p.includes(a) && p.includes(b));

const words = (s: string) => new Set(s.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? []);
const plain = (s: string | null) => (s ?? "").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

/** How alike two garments are, or 0 when they cannot be one. */
function likeness(a: Owned, b: Owned): number {
  if (a.pattern !== b.pattern) return 0;
  const [x, y] = [plain(a.brand), plain(b.brand)];
  if (x && y && !x.includes(y) && !y.includes(x)) return 0;
  const [kind, color] = [a.kind === b.kind, a.color === b.color];
  // One of the two may be off, never both.
  if (!(kind && color) && !(kind && mixup(COLOR_MIXUPS, a.color, b.color)) && !(color && mixup(KIND_MIXUPS, a.kind, b.kind))) return 0;
  if (a.kind === "accessory" && formOf(a.name) !== formOf(b.name)) return 0;
  const [p, q] = [words(a.name), words(b.name)];
  return (kind && color ? 2 : 1) + [...p].filter((w) => q.has(w)).length / Math.max(p.size, q.size, 1);
}

/** Questions about clothes still waiting to be confirmed. */
export const waitingDoubles = <T extends Owned & { status: string }>(garments: T[]) =>
  doubles(garments).filter((d) => [d.piece, ...d.candidates].some((g) => g.status === "review"));

/** Each piece that may be one of the others, with the likeliest first. */
export function doubles<T extends Owned>(garments: T[], most = 6): Doubt<T>[] {
  const real = garments.filter((g) => knows(g) >= 0 && !g.returnedOn);
  return real
    .map((piece) => {
      const alike = real
        .filter((g) => (knows(g) > knows(piece) || laterPhoto(piece, g)) && !piece.apart.includes(g.id) && !g.apart.includes(piece.id))
        .map((g) => ({ g, fit: likeness(piece, g) }))
        .filter((m) => m.fit > 0)
        .sort((a, b) => b.fit - a.fit);
      return { piece, candidates: alike.slice(0, most).map((m) => m.g), fit: alike[0]?.fit ?? 0 };
    })
    .filter((d) => d.fit > 0)
    .sort((a, b) => b.fit - a.fit)
    .map(({ piece, candidates }) => ({ piece, candidates }));
}

/** A list of clothes after one of them turned out to be another. */
export const swap = (ids: string[], from: string, to: string) => [...new Set(ids.map((id) => (id === from ? to : id)))];
