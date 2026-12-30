import { PGlite } from "@electric-sql/pglite";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import sharp from "sharp";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import * as schema from "./db/schema";

const h = vi.hoisted(() => ({ db: undefined as unknown, ask: vi.fn(), draw: vi.fn(), fetch: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("./db", async () => ({ getDb: async () => h.db, schema: await import("./db/schema") }));
vi.mock("ai", async (original) => ({ ...(await original<typeof import("ai")>()), generateText: h.ask, generateImage: h.draw, gateway: { getCredits: async () => ({ balance: "4.20" }) } }));
vi.mock("./fetch-picture", () => ({ fetchPicture: h.fetch }));

import { getGarments, getImportHistory, unpictured } from "./data";
import { MONTHLY } from "./quota";
import { brief, MAX_TRIES, pictureGarment, studioHealth } from "./studio";

const { garment, aiUse } = schema;
type New = typeof garment.$inferInsert;
const base = { userId: "ana", kind: "sweater", color: "navy", warmth: 3, formality: 3, source: "photo", status: "owned", hex: "#223355" } as const;
const PHOTO = `data:image/jpeg;base64,${Buffer.from("her photo").toString("base64")}`;
let db: ReturnType<typeof drizzle<typeof schema>>;
let png: Uint8Array;
beforeAll(async () => {
  db = drizzle(new PGlite(), { schema });
  await migrate(db, { migrationsFolder: "drizzle" });
  h.db = db;
  await db.insert(schema.user).values([{ id: "ana", name: "Ana", email: "ana@example.com" }, { id: "eve", name: "Eve", email: "eve@example.com" }]);
  png = new Uint8Array(await sharp({ create: { width: 896, height: 1120, channels: 3, background: "#fff" } }).png().toBuffer());
}, 30_000);
const fails = (statusCode?: number) => Object.assign(new Error("no"), { statusCode });
let makes: () => unknown;
beforeEach(async () => {
  await db.delete(garment);
  await db.delete(aiUse);
  vi.spyOn(console, "error").mockImplementation(() => {});
  makes = () => ({ image: { mediaType: "image/png", uint8Array: png } });
  h.ask.mockReset().mockResolvedValue({ text: "Crew neck, ribbed cuffs." });
  h.draw.mockReset().mockImplementation(async () => makes());
  h.fetch.mockReset().mockResolvedValue(null);
});
const add = (id: string, over: Partial<New> = {}) => db.insert(garment).values({ id, name: "Navy sweater", ...base, ...over });
const row = async (id: string) => (await db.select().from(garment).where(eq(garment.id, id)))[0];
const used = async () => (await db.select().from(aiUse))[0]?.used ?? 0;
const orders = () => h.draw.mock.calls.map(([o]) => o);

describe("a garment's picture", () => {
  it("is made and paid for once, even from two tabs", async () => {
    await add("a", { imageUrl: PHOTO, cutout: "" });
    const both = await Promise.all([pictureGarment("ana", "a"), pictureGarment("ana", "a")]);
    expect(both.filter((r) => "made" in r && r.made)).toHaveLength(1);
    expect(await pictureGarment("ana", "a")).toEqual({ made: false });
    expect(orders()).toHaveLength(1);
    expect(await used()).toBe(1);
    const { picture, pictureAt } = await row("a");
    // Free again straight away, for when its owner changes it.
    expect(pictureAt).toBeNull();
    expect(await sharp(Buffer.from(picture!.split(",")[1], "base64")).metadata()).toMatchObject({ format: "webp", width: 560, height: 700 });
  });

  it("is made from a description of the owner's photo, never the photo", async () => {
    await add("a", { imageUrl: PHOTO, cutout: "" });
    await pictureGarment("ana", "a");
    // Words alone: a picture would make this an object.
    expect(orders()[0].prompt).toEqual(expect.stringContaining("Crew neck, ribbed cuffs."));
  });

  it("uses the shop's own picture when that can still be read", async () => {
    await add("a", { source: "gmail", imageUrl: "https://shop.example/a.jpg" });
    h.fetch.mockResolvedValue(new Uint8Array([1]));
    await pictureGarment("ana", "a");
    expect(orders()[0].prompt).toEqual({ text: expect.stringContaining("@Image1"), images: [new Uint8Array([1])] });
  });

  it("is not made for examples, unconfirmed imports or someone else", async () => {
    await add("a", { source: "sample" });
    await add("b", { status: "review" });
    await add("c");
    for (const [who, id] of [["ana", "a"], ["ana", "b"], ["eve", "c"]]) expect(await pictureGarment(who, id)).toEqual({ made: false });
    expect(h.draw).not.toHaveBeenCalled();
  });

  it("costs nothing and can be tried again when there is no credit", async () => {
    await add("a");
    makes = () => { throw fails(402); };
    expect(await pictureGarment("ana", "a")).toMatchObject({ stop: true });
    expect(await used()).toBe(0);
    expect((await row("a")).pictureTries).toBe(0);
    expect(await studioHealth()).toEqual({ credit: true, made: 0, problems: { 402: 1 } });
    makes = () => ({ image: { mediaType: "image/png", uint8Array: png } });
    expect(await pictureGarment("ana", "a")).toEqual({ made: true });
    expect(await studioHealth()).toEqual({ credit: true, made: 1, problems: {} });
  });

  it("is given up on after a few failures", async () => {
    await add("a");
    makes = () => { throw new Error("No image generated."); };
    for (let i = 0; i < MAX_TRIES + 2; i++) await pictureGarment("ana", "a");
    expect(orders()).toHaveLength(MAX_TRIES);
    expect(unpictured(await getGarments("ana"))).toEqual([]);
  });

  it("stops at the month's limit", async () => {
    await add("a");
    await db.insert(aiUse).values({ userId: "ana", month: new Date().toISOString().slice(0, 7), kind: "picture", used: MONTHLY.picture });
    expect(await pictureGarment("ana", "a")).toMatchObject({ stop: true });
    expect(h.draw).not.toHaveBeenCalled();
  });

  it("is dropped if the garment was changed while it was being made", async () => {
    await add("a");
    makes = async () => { await db.update(garment).set({ color: "red" }).where(eq(garment.id, "a")); return { image: { mediaType: "image/png", uint8Array: png } }; };
    expect(await pictureGarment("ana", "a")).toEqual({ made: false });
    expect((await row("a")).picture).toBeNull();
  });
});

it("only wants pictures of what would be a drawing", async () => {
  await add("none", { source: "receipt" });
  await add("shop", { source: "gmail", imageUrl: "https://shop.example/a.jpg" });
  await add("waiting", { imageUrl: PHOTO });
  await add("ragged", { imageUrl: PHOTO, cutout: "" });
  await add("clean", { imageUrl: PHOTO, cutout: "data:image/webp;base64,AA" });
  await add("drawn", { picture: "" });
  await add("made", { picture: "data:image/webp;base64,AA" });
  const wanted = Object.fromEntries(unpictured(await getGarments("ana")).map(({ id, src, uncut }) => [id, { src, uncut }]));
  expect(wanted).toEqual({
    none: { src: null, uncut: false }, shop: { src: "https://shop.example/a.jpg", uncut: false },
    waiting: { src: null, uncut: true }, ragged: { src: null, uncut: false },
  });
  expect((await getGarments("ana")).find((g) => g.id === "made")!.picture).toMatch(/^\/api\/picture\/made\?made=/);
  expect((await getImportHistory("ana")).every((g) => g.picture === null)).toBe(true);
});

it("asks for a pair of shoes, and one of anything else", () => {
  const g = { name: "White sneakers", kind: "sneakers", color: "white", hex: null, pattern: "plain" } as const;
  expect(brief(g, null, false)).toContain("one pair only");
  expect(brief({ ...g, name: "Red shirt", kind: "shirt" }, null, false)).toContain("one item only");
});
