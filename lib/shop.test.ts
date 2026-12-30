import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { pickProducts } from "./shop";

const product = (title: string, shop: string, over: object = {}) => ({
  id: title, title, rating: { value: 4.6, count: 40 }, media: [{ type: "image", url: "https://cdn.shopify.com/a.jpg?v=1" }],
  variants: [{ id: title, url: `https://shop.example/p?variant=1&_gsid=abc`, price: { amount: 5999, currency: "USD" }, seller: { name: shop }, ...over }],
});
const all = { kind: "sweater" as const, sale: false, limit: 4, shopFor: "all" as const };

describe("products", () => {
  it("keeps one per shop, in the buyer's currency, for adults", () => {
    const found = [product("Navy sweater", "A"), product("Navy sweater 2", "A"), product("Kids navy sweater", "B"), product("Sweater", "C", { price: { amount: 100, currency: "PKR" } }), product("Knit", "D")];
    expect(pickProducts(found, "US", all).map((p) => p.shop)).toEqual(["A", "D"]);
  });
  it("shows only what buyers rate well, so a bargain from an unknown shop stays out", () => {
    const rated = (value: number, count: number) => ({ ...product(`Knit ${value} ${count}`, `Shop ${value} ${count}`), rating: { value, count } });
    const found = [rated(3.3, 400), rated(5, 2), { ...product("Unrated knit", "Z"), rating: undefined }, rated(4.2, 9)];
    expect(pickProducts(found, "US", all).map((p) => p.reviews)).toEqual([9]);
  });
  it("shows only the garment asked for", () => {
    const names = (kind: "raincoat" | "shirt" | "shoes", ...titles: string[]) => pickProducts(titles.map((t) => product(t, t)), "US", { ...all, kind }).map((p) => p.title);
    expect(names("raincoat", "Chelsea ankle rain boots", "Waterproof motorcycle jacket", "High Visibility Rain Coat", "Men's Rain Jacket", "Beige trench coat")).toEqual(["Men's Rain Jacket", "Beige trench coat"]);
    expect(names("shirt", "White T-shirt", "Grey sweatshirt", "White Oxford", "Linen shirt")).toEqual(["White Oxford", "Linen shirt"]);
    expect(names("shoes", "Loafer clogs", "Penny loafer", "Leather sneaker")).toEqual(["Loafer clogs", "Penny loafer"]);
  });
  it("leaves out what is labelled for the other department, wherever the label is", () => {
    const boot = (title: string, alt: string, handle = "") => ({ ...product(title, title), handle, media: [{ type: "image", url: "https://cdn.shopify.com/a.jpg", alt_text: alt }] });
    const found = [boot("AMIAS boot", "Square-Toe Knee-High Women's Boot"), boot("Layna boot", "Block-Heel Knee-High Boots"), boot("Field boot", "Field boot", "mens-field-boot"), boot("Trail boot", "Men’s and Women’s trail boot"), boot("Plain boot", "Plain boot")];
    const names = (shopFor: "men" | "women" | "all") => pickProducts(found, "US", { ...all, limit: 9, kind: "boots", shopFor }).map((p) => p.title);
    expect(names("men")).toEqual(["Field boot", "Trail boot", "Plain boot"]);
    expect(names("women")).toEqual(["AMIAS boot", "Layna boot", "Trail boot", "Plain boot"]);
    expect(names("all")).toHaveLength(5);
  });
  it("leaves the link untouched, because commission depends on it", () => {
    expect(pickProducts([product("Knit", "A")], "US", all)[0]).toMatchObject({ url: "https://shop.example/p?variant=1&_gsid=abc", price: "$59.99", was: null, promoted: false });
  });
  it("shows reductions, and only those when asked", () => {
    const found = [product("Full price knit", "A"), product("Reduced knit", "B", { list_price: { amount: 10000, currency: "USD" }, placement: { type: "affiliate" } })];
    expect(pickProducts(found, "US", { ...all, sale: true })).toMatchObject([{ title: "Reduced knit", was: "$100", promoted: true }]);
  });
  it("skips results without a safe link, price or picture", () => {
    const found = [product("Knit A", "A", { url: "javascript:alert(1)" }), product("Knit B", "B", { price: undefined }), { ...product("Knit C", "C"), media: [] }];
    expect(pickProducts(found, "US", all)).toEqual([]);
  });
});
