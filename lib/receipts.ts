import type { Garment } from "./db/schema";

// Works out what a receipt or return email means for the wardrobe. Pure, so it can be tested without email or AI.

/** An item read from an email. `product` and `shade` are the shop's own words, which is what lets a return find its purchase. */
export interface ReceiptItem {
  name: string;
  brand: string | null;
  kind: Garment["kind"];
  color: Garment["color"];
  product: string | null;
  shade: string | null;
  orderNumber: string | null;
  returned: boolean;
}

export type Known = Omit<ReceiptItem, "returned"> & Pick<Garment, "id" | "status" | "purchasedOn" | "returnedOn">;

export interface Changes<T> {
  /** New rows. Status "returned" is a return whose purchase has not been read yet; it stays hidden. */
  add: { item: T; status: "review" | "returned"; purchasedOn: string | null; returnedOn: string | null }[];
  /** Garments already in the wardrobe that a return email now points to. */
  flag: { id: string; returnedOn: string }[];
  /** Hidden returns that have now met their purchase. */
  drop: string[];
}

const IGNORED = new Set(["the", "and", "in", "men", "women", "mens", "womens"]);

function words(text: string | null): Set<string> {
  const found = (text ?? "").toLowerCase().replace(/['’]/g, "").match(/[\p{L}\p{N}]+/gu) ?? [];
  // "Pants" and "Pant" are the same product to a shop.
  return new Set(found.filter((w) => w.length > 1 && !IGNORED.has(w)).map((w) => (w.length > 3 ? w.replace(/s$/, "") : w)));
}

/** 1 for the same words in any order, 0 for none shared. */
function overlap(a: string | null, b: string | null): number {
  const [x, y] = [words(a), words(b)];
  if (!x.size || !y.size) return 0;
  return (2 * [...x].filter((w) => y.has(w)).length) / (x.size + y.size);
}

type Described = Omit<ReceiptItem, "returned">;

const plain = (s: string | null) => (s ?? "").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
const conflict = (a: string | null, b: string | null) => plain(a) !== "" && plain(b) !== "" && plain(a) !== plain(b);
// "Acme" and "Acme Clothing" are one shop.
const otherBrand = (a: string | null, b: string | null) => conflict(a, b) && overlap(a, b) === 0;
const sameShade = (a: Described, b: Described) => (a.shade && b.shade ? overlap(a.shade, b.shade) === 1 : a.color === b.color);

/** Strict, because a duplicate is dropped without asking. */
export function sameItem(a: Described, b: Described): boolean {
  if (otherBrand(a.brand, b.brand)) return false;
  if (a.product && b.product) return overlap(a.product, b.product) === 1 && sameShade(a, b);
  return a.kind === b.kind && a.color === b.color && plain(a.brand) === plain(b.brand) && plain(a.name) === plain(b.name);
}

/** How well a return fits a purchase, or 0. Looser, because shops reword names and the owner has the final say. */
export function returnFit(back: Described, bought: Described): number {
  if (conflict(back.orderNumber, bought.orderNumber) || otherBrand(back.brand, bought.brand) || !sameShade(back, bought)) return 0;
  const score = overlap(back.product, bought.product);
  return score >= 0.75 ? score : 0;
}

const DAY = 86_400_000;
const daysBetween = (a: string, b: string) => Math.abs(Date.parse(a) - Date.parse(b)) / DAY;

/** Emails can arrive in either order: Gmail lists the newest first, so a return is usually read before its purchase. */
export function reconcile<T extends ReceiptItem>(known: Known[], items: T[], day: string, dated = true): Changes<T> {
  const changes: Changes<T> = { add: [], flag: [], drop: [] };
  const purchasedOn = dated ? day : null;

  const bought = items.filter((i) => !i.returned);
  const hidden = known.filter((k) => k.status === "returned" && k.returnedOn && (!dated || k.returnedOn >= day));
  const pairs = hidden
    .flatMap((back) => bought.map((item) => ({ back, item, fit: returnFit(back, item) })))
    .filter((p) => p.fit > 0)
    .sort((a, b) => b.fit - a.fit);
  const returnedOn = new Map<T, string>();
  for (const { back, item } of pairs) {
    if (returnedOn.has(item) || changes.drop.includes(back.id)) continue;
    returnedOn.set(item, back.returnedOn!);
    changes.drop.push(back.id);
  }

  const inWardrobe: Described[] = known.filter((k) => k.status === "owned" || (k.status === "review" && !k.returnedOn));
  for (const item of bought) {
    if (inWardrobe.some((k) => sameItem(k, item))) continue;
    changes.add.push({ item, status: "review", purchasedOn, returnedOn: returnedOn.get(item) ?? null });
    inWardrobe.push(item);
  }

  const flagged = new Set<string>();
  for (const item of items.filter((i) => i.returned)) {
    // One return sends several emails: requested, on its way, received, refunded.
    if (known.some((k) => k.returnedOn && daysBetween(k.returnedOn, day) <= 60 && returnFit(item, k) > 0)) continue;
    const [best] = known
      .filter((k) => k.status !== "returned" && !k.returnedOn && !flagged.has(k.id) && (!k.purchasedOn || k.purchasedOn <= day))
      .map((k) => ({ k, fit: returnFit(item, k) }))
      .filter((m) => m.fit > 0)
      .sort((a, b) => b.fit - a.fit || (b.k.purchasedOn ?? "").localeCompare(a.k.purchasedOn ?? ""));
    if (best) {
      flagged.add(best.k.id);
      changes.flag.push({ id: best.k.id, returnedOn: day });
    } else {
      changes.add.push({ item, status: "returned", purchasedOn: null, returnedOn: day });
    }
  }
  return changes;
}
