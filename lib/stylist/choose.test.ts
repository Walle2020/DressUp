import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import * as schema from "../db/schema";
import type { Garment } from "../db/schema";
import { KINDS, type Color, type Kind } from "../wardrobe";

const h = vi.hoisted(() => ({ db: undefined as unknown, ask: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("../db", async () => ({ getDb: async () => h.db, schema: await import("../db/schema") }));
vi.mock("ai", () => ({ generateText: h.ask, Output: { object: (x: unknown) => x } }));

import { understand } from "../understand";
import { choose } from "./choose";
import { likeness, rankOutfits, shortlistOutfits, suggest, TOO_ALIKE } from "./engine";
import { isSportShoe } from "./sense";

const g = (id: string, name: string, kind: Kind, color: Color = "navy", over: Partial<Garment> = {}): Garment => ({
  id, userId: "ana", name, kind, color, brand: null, apart: [], pattern: "plain", warmth: KINDS[kind].warmth, formality: KINDS[kind].formality,
  waterproof: false, everyday: true, hex: null, accent: null, imageUrl: null, cutout: null, picture: null, pictureTries: 0, pictureAt: null, pictureProblem: null, source: "gmail", status: "owned", purchasedOn: null, returnedOn: null,
  product: null, shade: null, orderNumber: null, seen: 0, createdAt: new Date(0), ...over,
});
const roll = g("roll", "Moss cashmere turtleneck", "sweater", "olive");
const tee = g("tee", "Grey T-shirt", "tshirt", "grey");
const oxford = g("oxford", "White Oxford shirt", "shirt", "white");
const chinos = g("chinos", "Cream chinos", "trousers", "cream");
const jeans = g("jeans", "Dark jeans", "jeans", "denim");
const cleats = g("cleats", "Black cycling shoes", "shoes", "black", { brand: "Peloton" });
const cold = { tempC: 11, rain: false, formality: 3 };
const day = { day: "2026-12-30", plan: "a workday", verdicts: 0 };

let db: ReturnType<typeof drizzle<typeof schema>>;
beforeAll(async () => {
  db = drizzle(new PGlite(), { schema });
  await migrate(db, { migrationsFolder: "drizzle" });
  h.db = db;
  await db.insert(schema.user).values({ id: "ana", name: "Ana", email: "ana@example.com" });
}, 30_000);
beforeEach(async () => { h.ask.mockReset(); await db.delete(schema.pick); await db.delete(schema.garment); await db.delete(schema.aiUse); });

describe("common sense", () => {
  it("knows shoes made for one activity", () => {
    for (const s of [cleats, g("a", "White shoes", "sneakers", "white", { product: "Spin Shoe II" }), g("b", "Golf shoes", "shoes")]) expect(isSportShoe(s)).toBe(true);
    for (const s of [g("c", "Brown leather loafers", "shoes"), g("d", "Grey running shoes", "sneakers"), g("e", "Peloton hoodie", "hoodie")]) expect(isSportShoe(s)).toBe(false);
  });

  it("never suggests something not meant for every day, even as the only pair", () => {
    const outfits = suggest([roll, tee, chinos, { ...cleats, everyday: false }], cold);
    expect(outfits.length).toBeGreaterThan(0);
    for (const o of outfits) expect(o.pieces.map((p) => p.id)).not.toContain("cleats");
  });

  it("puts a roll neck over a T-shirt rather than a collar", () => {
    const best = rankOutfits([roll, tee, oxford, chinos], cold).find((o) => o.pieces.some((p) => p.id === "roll"))!;
    expect(best.pieces.map((p) => p.id)).toContain("tee");
  });

  it("marks clothes that were saved before this was known", async () => {
    await db.insert(schema.garment).values([cleats, { ...g("boots", "Brown Chelsea boots", "boots", "brown") }, { ...g("wrap", "Wrapped-toe pumps", "shoes") }]);
    const update = readFileSync("drizzle/0007_common_sense.sql", "utf8").split("--> statement-breakpoint").find((s) => s.trim().startsWith("UPDATE"))!;
    await db.execute(sql.raw(update));
    const rows = Object.fromEntries((await db.select().from(schema.garment)).map((r) => [r.id, [r.kind, r.everyday]]));
    expect(rows).toEqual({ cleats: ["sneakers", false], boots: ["boots", true], wrap: ["shoes", true] });
  });
});

describe("a second opinion", () => {
  const wardrobe = [roll, tee, oxford, chinos, jeans];
  const codes = () => Object.fromEntries([...String(h.ask.mock.lastCall![0].prompt).matchAll(/^(P\d+): ([^;\n]+)/gm)].map(([, c, n]) => [n, c]));

  it("offers what Claude picks, and does not ask again for the same day", async () => {
    const list = shortlistOutfits(rankOutfits(wardrobe, cold));
    const other = list.findIndex((o) => likeness(list[2], o) === 0);
    expect(other).toBeGreaterThan(-1);
    h.ask.mockResolvedValue({ output: { neverWear: [], best: [{ outfit: 3, why: "Because." }, { outfit: 3, why: "Twice." }, { outfit: other + 1, why: "Also." }, { outfit: 99, why: "Made up." }] } });
    const first = await choose("ana", wardrobe, cold, [], day);
    expect(first.map((o) => o.pieces.map((p) => p.id))).toEqual([list[2], list[other]].map((o) => o.pieces.map((p) => p.id)));
    expect(first[0].why).toBe("Because.");
    const again = await choose("ana", wardrobe, { ...cold, tempC: 11.4 }, [], day);
    expect(again.map((o) => o.pieces.map((p) => p.id))).toEqual(first.map((o) => o.pieces.map((p) => p.id)));
    expect(h.ask).toHaveBeenCalledTimes(1);
    await choose("ana", wardrobe, cold, [], { ...day, verdicts: 1 });
    expect(h.ask).toHaveBeenCalledTimes(2);
  });

  it("does not offer the same look twice, even when Claude approves both", async () => {
    const list = shortlistOutfits(rankOutfits(wardrobe, cold));
    const same = list.findIndex((o, i) => i > 0 && likeness(list[0], o) > TOO_ALIKE);
    h.ask.mockResolvedValue({ output: { neverWear: [], best: [{ outfit: 1, why: "One." }, { outfit: same + 1, why: "Nearly the same." }] } });
    const [a, b] = await choose("ana", wardrobe, cold, [], day);
    expect(a.why).toBe("One.");
    expect(likeness(a, b)).toBeLessThanOrEqual(TOO_ALIKE);
  });

  it("goes without the only shoes when they are ruled out", async () => {
    const odd = g("odd", "Black performance shoes", "shoes", "black");
    h.ask.mockImplementationOnce(async () => ({ output: { neverWear: [codes()["Black performance shoes"]], best: [{ outfit: 1, why: "x" }] } }));
    h.ask.mockResolvedValueOnce({ output: { neverWear: [], best: [{ outfit: 1, why: "Better." }] } });
    const [o] = await choose("ana", [...wardrobe, odd], cold, [], day);
    expect(o.why).toBe("Better.");
    expect(o.pieces.map((p) => p.id)).not.toContain("odd");
  });

  it("falls back to the rules when Claude cannot be reached", async () => {
    h.ask.mockRejectedValue(new Error("down"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect((await choose("ana", wardrobe, cold, [], day)).length).toBe(2);
    expect(await db.select().from(schema.pick)).toEqual([]);
  });
});

describe("shades", () => {
  it("are worked out once, and keep someone's own choice about daily outfits", async () => {
    const mine = { ...oxford, everyday: false };
    await db.insert(schema.garment).values([roll, cleats, mine]);
    h.ask.mockResolvedValue({ output: { items: [{ code: "G1", everyday: true, hex: "#4b5443" }, { code: "G2", everyday: false, hex: "#111111" }, { code: "G3", everyday: true, hex: "#ffffff" }, { code: "G9", everyday: true, hex: "#ffffff" }] } });
    const seen = await understand("ana", [roll, cleats, mine]);
    expect(seen.map((x) => [x.hex, x.everyday, x.kind])).toEqual([["#4b5443", true, "sweater"], ["#111111", false, "sneakers"], ["#ffffff", false, "shirt"]]);
    await understand("ana", seen);
    expect(h.ask).toHaveBeenCalledTimes(1);
    expect((await db.select().from(schema.garment)).every((r) => r.hex)).toBe(true);
  });
});
