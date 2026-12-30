import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createServer, type Server } from "node:https";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import sharp from "sharp";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import * as schema from "./db/schema";
import type { Garment } from "./db/schema";
import { KINDS, type Kind } from "./wardrobe";

const h = vi.hoisted(() => ({ db: undefined as unknown, ask: vi.fn(), fetch: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("./db", async () => ({ getDb: async () => h.db, schema: await import("./db/schema") }));
vi.mock("ai", async (original) => ({ ...(await original<typeof import("ai")>()), generateText: h.ask }));
vi.mock("./fetch-picture", async (original) => ({ ...(await original<typeof import("./fetch-picture")>()), fetchPicture: h.fetch }));

import { describe as describeOutfit, lookKey, lookUrl, pictureOutfit, readyLooks } from "./look";
import { MONTHLY } from "./quota";

const { fetchPicture, isPublic } = await vi.importActual<typeof import("./fetch-picture")>("./fetch-picture");
const g = (id: string, name: string, kind: Kind, over: Partial<Garment> = {}): Garment => ({
  id, userId: "ana", name, kind, color: "navy", brand: null, apart: [], pattern: "plain", warmth: KINDS[kind].warmth, formality: KINDS[kind].formality,
  waterproof: false, everyday: true, hex: null, accent: null, imageUrl: null, cutout: null, picture: null, pictureTries: 0, pictureAt: null, pictureProblem: null, source: "gmail", status: "owned", purchasedOn: null, returnedOn: null,
  product: null, shade: null, orderNumber: null, seen: 0, createdAt: new Date(0), ...over,
});
const roll = g("roll", "Moss turtleneck", "sweater", { hex: "#4b5443", imageUrl: "https://shop.example/roll.jpg" });
const tee = g("tee", "Grey T-shirt", "tshirt", { imageUrl: "data:image/jpeg;base64,AAAA" });
const chinos = g("chinos", "Cream chinos", "trousers", { imageUrl: "https://shop.example/gone.jpg" });
const ids = ["roll", "tee", "chinos"];
const key = lookKey([roll, tee, chinos], "men");

let db: ReturnType<typeof drizzle<typeof schema>>;
let png: Buffer;
beforeAll(async () => {
  db = drizzle(new PGlite(), { schema });
  await migrate(db, { migrationsFolder: "drizzle" });
  h.db = db;
  await db.insert(schema.user).values([{ id: "ana", name: "Ana", email: "ana@example.com" }, { id: "eve", name: "Eve", email: "eve@example.com" }]);
  await db.insert(schema.garment).values([roll, tee, chinos]);
  png = await sharp({ create: { width: 800, height: 1200, channels: 3, background: "#fff" } }).png().toBuffer();
}, 30_000);
beforeEach(async () => {
  await db.delete(schema.look);
  await db.delete(schema.aiUse);
  vi.spyOn(console, "error").mockImplementation(() => {});
  h.ask.mockReset().mockResolvedValue({ files: [{ mediaType: "image/png", uint8Array: new Uint8Array(png) }] });
  h.fetch.mockReset().mockImplementation(async (url: string) => (url.endsWith("roll.jpg") ? new Uint8Array([1]) : null));
});
const used = async () => (await db.select().from(schema.aiUse))[0]?.used ?? 0;

describe("pictures of outfits", () => {
  it("are made once, small, and then reused in any order", async () => {
    expect(await pictureOutfit("ana", "men", ids)).toEqual({ url: lookUrl(key) });
    expect(await pictureOutfit("ana", "men", [...ids].reverse())).toEqual({ url: lookUrl(key) });
    expect(h.ask).toHaveBeenCalledTimes(1);
    expect(await used()).toBe(1);
    const [row] = await db.select().from(schema.look);
    expect(await sharp(Buffer.from(row.image!, "base64")).metadata()).toMatchObject({ format: "jpeg", width: 720, height: 1080 });
    expect([...(await readyLooks("ana", [key, "other"]))]).toEqual([key]);
    expect((await readyLooks("eve", [key])).size).toBe(0);
  });

  it("use shops' pictures, but never someone's own photos", async () => {
    await pictureOutfit("ana", "men", ids);
    expect(h.fetch.mock.calls.map(([u]) => u).sort()).toEqual(["https://shop.example/gone.jpg", "https://shop.example/roll.jpg"]);
    const { content } = h.ask.mock.lastCall![0].messages[0];
    expect(content.map((c: { type: string }) => c.type)).toEqual(["text", "file"]);
    expect(content[0].text).toMatch(/Moss turtleneck.*picture 1/);
    expect(content[0].text).not.toMatch(/picture 2/);
  });

  it("show an adult without a face, and no invented shoes", () => {
    const text = describeOutfit([roll, chinos], "women", []);
    expect(text).toContain("adult woman");
    expect(text).toContain("no head or face");
    expect(text).toContain("no feet or shoes");
    expect(describeOutfit([roll, chinos, g("s", "White sneakers", "sneakers")], "all", [])).toContain("adult person");
  });

  it("are not paid for twice by two open tabs, nor stuck behind an attempt that died", async () => {
    let finish!: (v: unknown) => void;
    h.ask.mockReturnValueOnce(new Promise((r) => { finish = r; }));
    const first = pictureOutfit("ana", "men", ids);
    await vi.waitFor(() => expect(h.ask).toHaveBeenCalled());
    expect(await pictureOutfit("ana", "men", ids)).toEqual({ waiting: true });
    finish({ files: [{ mediaType: "image/png", uint8Array: new Uint8Array(png) }] });
    expect(await first).toEqual({ url: lookUrl(key) });
    await db.update(schema.look).set({ image: null, triedAt: new Date(Date.now() - 120_000) });
    expect(await pictureOutfit("ana", "men", ids)).toEqual({ url: lookUrl(key) });
    expect(h.ask).toHaveBeenCalledTimes(2);
  });

  it("cannot be asked for with someone else's clothes", async () => {
    expect(await pictureOutfit("eve", "men", ids)).toHaveProperty("error");
    expect(h.ask).not.toHaveBeenCalled();
  });

  it("say when credit is missing, without using up the month", async () => {
    h.ask.mockRejectedValueOnce(Object.assign(new Error("no credit"), { statusCode: 402 }));
    expect(await pictureOutfit("ana", "men", ids)).toEqual({ error: expect.stringContaining("add credit") });
    expect(await used()).toBe(0);
    h.ask.mockRejectedValueOnce(new Error("timed out"));
    expect(await pictureOutfit("ana", "men", ids)).toEqual({ error: expect.stringContaining("just now") });
    expect(await used()).toBe(1);
    expect(await pictureOutfit("ana", "men", ids)).toEqual({ url: lookUrl(key) });
  });

  it("stop at the monthly limit", async () => {
    await db.insert(schema.aiUse).values({ userId: "ana", month: new Date().toISOString().slice(0, 7), kind: "look", used: MONTHLY.look });
    expect(await pictureOutfit("ana", "men", ids)).toEqual({ error: expect.stringContaining("next month") });
    expect(h.ask).not.toHaveBeenCalled();
    expect(await db.select().from(schema.look).where(eq(schema.look.userId, "ana"))).toEqual([]);
  });
});

describe("fetching a shop's picture", () => {
  it("knows this server's own network from the internet", () => {
    for (const a of ["127.0.0.1", "10.1.2.3", "169.254.169.254", "172.20.0.1", "192.168.1.1", "100.64.0.1", "0.0.0.0", "::1", "fd00::1", "fe80::1", "::ffff:127.0.0.1", "2002:7f00:1::", "nonsense"]) expect(isPublic(a), a).toBe(false);
    for (const a of ["8.8.8.8", "151.101.1.1", "2606:4700::1111"]) expect(isPublic(a), a).toBe(true);
  });

  let server: Server;
  let dir: string;
  let hits: string[] = [];
  const at = (path: string) => `https://localhost${path}`;
  const local = () => ({ port: (server.address() as AddressInfo).port, ca: readFileSync(join(dir, "c.pem")) });
  beforeAll(async () => {
    dir = mkdtempSync(join(tmpdir(), "look-"));
    execFileSync("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-keyout", join(dir, "k.pem"), "-out", join(dir, "c.pem"), "-days", "2", "-subj", "/CN=localhost", "-addext", "subjectAltName=DNS:localhost"], { stdio: "ignore" });
    server = createServer({ key: readFileSync(join(dir, "k.pem")), cert: readFileSync(join(dir, "c.pem")) }, (req, res) => {
      hits.push(req.url!);
      if (req.url === "/ok") res.end(png);
      else if (req.url === "/moved") res.writeHead(302, { location: "/ok" }).end();
      else if (req.url === "/inward") res.writeHead(302, { location: "https://127.0.0.1/ok" }).end();
      else if (req.url === "/loop") res.writeHead(302, { location: "/loop" }).end();
      else if (req.url === "/page") res.end("<html></html>");
      else if (req.url === "/huge") res.end(Buffer.alloc(7_000_000));
      else res.writeHead(404).end();
    });
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  });
  afterAll(() => { server.close(); rmSync(dir, { recursive: true }); });

  it("refuses a name that leads inward", async () => {
    hits = [];
    expect(await fetchPicture(at("/ok"), local())).toBeNull();
    expect(await fetchPicture("https://127.0.0.1/ok", local())).toBeNull();
    expect(await fetchPicture("http://shop.example/ok")).toBeNull();
    expect(hits).toEqual([]);
  });

  it("follows a redirect, shrinks the picture and ignores anything else", async () => {
    // Only this test may reach the machine it runs on.
    const lookup: NonNullable<Parameters<typeof fetchPicture>[1]>["lookup"] = (_, o, done) => (o.all ? done(null, [{ address: "127.0.0.1", family: 4 }]) : done(null, "127.0.0.1", 4));
    const read = (path: string) => fetchPicture(at(path), { ...local(), lookup });
    expect(await sharp(await read("/moved") as Uint8Array).metadata()).toMatchObject({ format: "jpeg", height: 640 });
    for (const path of ["/inward", "/loop", "/page", "/huge", "/gone"]) expect(await read(path), path).toBeNull();
  });
});
