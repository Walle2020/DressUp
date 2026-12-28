import { expect, it } from "vitest";
import { reconcile, type Known, type ReceiptItem } from "./receipts";

let n = 0;
const item = (o: Partial<ReceiptItem>): ReceiptItem => ({
  name: "Navy blazer", brand: "Acme", kind: "blazer", color: "navy", product: "Soft Wool Blazer", shade: "Deep Navy",
  orderNumber: null, returned: false, ...o,
});
const known = (o: Partial<Known>): Known => {
  const { returned: _, ...rest } = item({});
  return { ...rest, id: `k${n++}`, status: "review", purchasedOn: "2026-01-05", returnedOn: null, ...o };
};
/** Applies changes the way the app does, so tests can read several emails in a row. */
function read(state: Known[], items: ReceiptItem[], day: string): Known[] {
  const c = reconcile(state, items, day);
  return [
    ...state.filter((k) => !c.drop.includes(k.id)).map((k): Known => {
      const f = c.flag.find((x) => x.id === k.id);
      return f ? { ...k, status: "review", returnedOn: f.returnedOn } : k;
    }),
    ...c.add.map(({ item: { returned: _, ...i }, ...r }): Known => ({ ...i, ...r, id: `k${n++}` })),
  ];
}
const visible = (s: Known[]) => s.filter((k) => k.status !== "returned");

it("flags a purchase when its return was read first, as Gmail lists it", () => {
  let s = read([], [item({ returned: true, orderNumber: "#100" })], "2026-02-02");
  expect(visible(s)).toEqual([]);
  s = read(s, [item({ orderNumber: "100" })], "2026-01-05");
  expect(s).toHaveLength(1);
  expect(s[0]).toMatchObject({ status: "review", purchasedOn: "2026-01-05", returnedOn: "2026-02-02" });
});

it("sends an owned garment back to review when a return arrives later", () => {
  const s = read([known({ status: "owned" })], [item({ returned: true })], "2026-02-02");
  expect(s).toHaveLength(1);
  expect(s[0]).toMatchObject({ status: "review", returnedOn: "2026-02-02" });
});

it("keeps one blazer when it was bought, returned and bought again", () => {
  const emails: [ReceiptItem[], string][] = [
    [[item({ orderNumber: "200" })], "2026-12-20"],
    [[item({ orderNumber: "100", returned: true })], "2026-02-02"],
    [[item({ orderNumber: "100" })], "2026-01-05"],
  ];
  for (const order of [emails, [...emails].reverse()]) {
    const kept = visible(order.reduce<Known[]>((s, [i, d]) => read(s, i, d), [])).filter((k) => !k.returnedOn);
    expect(kept.map((k) => k.purchasedOn)).toEqual(["2026-12-20"]);
  }
});

it("matches reworded product names, but not another colour or product", () => {
  const pants = known({ brand: "Peak Co-op", product: "Powder Insulated Snow Pants - Women's", shade: "Cherry", color: "burgundy", kind: "snow" });
  const other = known({ brand: "Ridge", product: "Trail Snow Pants - Women's", shade: "Night Navy", kind: "snow" });
  const back = item({ brand: "Peak", product: "Powder Insulated Pant, Women's", shade: "CHERRY", color: "red", kind: "snow", returned: true });
  expect(reconcile([other, pants], [back], "2026-02-11").flag).toEqual([{ id: pants.id, returnedOn: "2026-02-11" }]);
  expect(reconcile([pants], [{ ...back, shade: "Black" }], "2026-02-11").flag).toEqual([]);
});

it("counts the several emails about one return once", () => {
  let s = read([known({}), known({ purchasedOn: "2025-06-01", orderNumber: "1" })], [item({ returned: true })], "2026-02-03");
  s = read(s, [item({ returned: true })], "2026-02-11");
  expect(s).toHaveLength(2);
  expect(s.filter((k) => k.returnedOn)).toHaveLength(1);
});

it("does not tie a return to something bought afterwards", () => {
  const s = read([known({ purchasedOn: "2026-12-20" })], [item({ returned: true })], "2026-02-02");
  expect(visible(s)[0].returnedOn).toBeNull();
});

it("handles an exchange that takes one item back and adds another", () => {
  const s = read([known({})], [item({ returned: true }), item({ shade: "Charcoal", color: "grey" })], "2026-01-20");
  expect(s.map((k) => [k.shade, k.returnedOn])).toEqual([["Deep Navy", "2026-01-20"], ["Charcoal", null]]);
});

it("keeps similar items that the shop names differently, and drops repeats", () => {
  const trunks = { name: "Floral swim trunks", kind: "swimwear", color: "multicolor", product: "Beach Trunk" } as const;
  const both = [item({ ...trunks, shade: "Green Floral" }), item({ ...trunks, shade: "Scales" })];
  const s = read([], both, "2026-06-25");
  expect(s).toHaveLength(2);
  expect(read(s, both, "2026-06-26")).toHaveLength(2);
});
