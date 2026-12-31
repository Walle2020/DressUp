import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import * as schema from "./db/schema";

const h = vi.hoisted(() => ({ db: undefined as unknown, token: "t" as string | null, extract: vi.fn(), gmail: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("./db", async () => ({ getDb: async () => h.db, schema: await import("./db/schema") }));
vi.mock("./tokens", () => ({ accessToken: async () => h.token, permissions: vi.fn() }));
vi.mock("./extract", async (original) => ({ ...(await original<typeof import("./extract")>()), extractFromReceipt: h.extract }));
vi.mock("./google", () => ({ GoogleAccessError: class extends Error {}, GoogleSetupError: class extends Error {}, listReceipts: h.gmail }));

import { readMail } from "./importer";

interface Mail { id: string; subject: string; receivedDateTime: string; internetMessageId: string; parentFolderId: string }
let inbox: Mail[];
let calls: URL[];
let refuse: { status: number; code: string } | null;
let busy = 0;
let busiest = 0;
const at = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString().slice(0, 19) + "Z";
const mail = (n: number, subject = `Your order ${n} is confirmed`, over: Partial<Mail> = {}): Mail => ({ id: `m${n}`, subject, receivedDateTime: at(n), internetMessageId: `<${n}@shop>`, parentFolderId: "inbox", ...over });

let db: ReturnType<typeof drizzle<typeof schema>>;
beforeAll(async () => {
  db = drizzle(new PGlite(), { schema });
  await migrate(db, { migrationsFolder: "drizzle" });
  h.db = db;
  await db.insert(schema.user).values({ id: "ana", name: "Ana", email: "ana@hotmail.com" });
}, 30_000);

beforeEach(async () => {
  await db.delete(schema.importedEmail);
  await db.delete(schema.aiUse);
  vi.spyOn(console, "error").mockImplementation(() => {});
  h.token = "t";
  h.extract.mockReset().mockResolvedValue([]);
  h.gmail.mockReset().mockResolvedValue({ ids: [], read: vi.fn() });
  [inbox, calls, refuse, busy, busiest] = [[], [], null, 0, 0];
  vi.stubGlobal("fetch", async (input: string) => {
    const url = new URL(input);
    calls.push(url);
    busiest = Math.max(busiest, ++busy);
    await new Promise((done) => setTimeout(done, 1));
    busy--;
    if (refuse) return Response.json({ error: { code: refuse.code } }, { status: refuse.status });
    const [, folder] = url.pathname.match(/mailFolders\/(\w+)$/) ?? [];
    if (folder) return Response.json({ id: folder });
    const [, id] = url.pathname.match(/messages\/(\w+)$/) ?? [];
    if (id) {
      const m = inbox.find((m) => m.id === id)!;
      return Response.json({ ...m, from: { emailAddress: { name: "Acme", address: "a@shop.example" } }, sentDateTime: m.receivedDateTime, body: { contentType: "html", content: "<p>Navy sweater</p>" } });
    }
    const [, ge, , lt] = url.searchParams.get("$filter")!.match(/ge (\S+)( and receivedDateTime lt (\S+))?/)!;
    const value = inbox.filter((m) => Date.parse(m.receivedDateTime) >= Date.parse(ge) && (!lt || Date.parse(m.receivedDateTime) < Date.parse(lt)))
      .sort((a, b) => b.receivedDateTime.localeCompare(a.receivedDateTime)).slice(0, Number(url.searchParams.get("$top")));
    return Response.json({ value });
  });
});

/** Reads until there is nothing left, as the browser does. */
async function readAll(boxes: ("gmail" | "outlook")[] = ["outlook"], through: Date | null = null) {
  let next: string | undefined;
  let checked = 0;
  for (let i = 0; i < 100; i++) {
    const page = await readMail("ana", boxes, through, next);
    if ("error" in page) return page;
    checked += page.checked;
    if (!page.next) return { checked, pages: i + 1 };
    next = page.next;
  }
  throw new Error("never finished");
}
const opened = () => calls.filter((c) => /messages\/m/.test(c.pathname)).map((c) => c.pathname.split("/").pop());

describe("order emails in Hotmail and Outlook", () => {
  it("opens each order once, a few at a time, and nothing else", async () => {
    inbox = [...Array.from({ length: 20 }, (_, i) => mail(i)), mail(50, "Lunch?"), mail(51, "Your order has shipped"),
      mail(52, undefined, { parentFolderId: "deleteditems" }), mail(53, undefined, { parentFolderId: "junkemail" })];
    expect(await readAll()).toEqual({ checked: 20, pages: 3 });
    expect(opened()).toHaveLength(20);
    expect(new Set(opened()).size).toBe(20);
    expect(h.extract.mock.calls[0][0]).toContain("From: Acme <a@shop.example>\nSubject: Your order");
    // Microsoft refuses a fifth request to the same mailbox.
    expect(busiest).toBeLessThanOrEqual(4);
    calls = [];
    expect(await readAll()).toMatchObject({ checked: 20 });
    expect(opened()).toEqual([]);
  });

  it("misses nothing when many arrive in the same second or fill a page", async () => {
    inbox = Array.from({ length: 1210 }, (_, i) => mail(i, i % 100 < 3 ? undefined : "Newsletter"));
    inbox.push(...Array.from({ length: 12 }, (_, i) => mail(2000 + i, undefined, { receivedDateTime: at(499) })));
    const orders = inbox.filter((m) => m.subject.startsWith("Your order")).length;
    expect(await readAll()).toMatchObject({ checked: orders });
    expect(new Set(opened()).size).toBe(orders);
  });

  it("gets through a very full mailbox with no orders", async () => {
    inbox = Array.from({ length: 4000 }, (_, i) => mail(i, "Newsletter"));
    expect(await readAll()).toEqual({ checked: 0, pages: 2 });
  });

  it("goes back three years at first, and two days before the last check after that", async () => {
    inbox = [mail(10), mail(3 * 1440, undefined), mail(4 * 366 * 1440)];
    expect(await readAll()).toMatchObject({ checked: 2 });
    expect(await readAll(["outlook"], new Date())).toMatchObject({ checked: 1 });
  });

  it("goes on to Gmail when someone has both", async () => {
    inbox = [mail(1)];
    h.gmail.mockResolvedValueOnce({ ids: [], nextPageToken: "p2", read: vi.fn() });
    await readAll(["outlook", "gmail"]);
    expect(h.gmail.mock.calls).toEqual([["newer_than:3y", undefined], ["newer_than:3y", "p2"]]);
  });

  it("says which mailbox to connect again", async () => {
    refuse = { status: 401, code: "InvalidAuthenticationToken" };
    expect(await readAll()).toMatchObject({ reconnect: "outlook" });
    h.token = null;
    expect(await readAll()).toMatchObject({ reconnect: "outlook" });
  });

  it("does not blame the permission for anything else", async () => {
    refuse = { status: 404, code: "MailboxNotEnabledForRESTAPI" };
    expect(await readAll()).toEqual({ error: "That Microsoft account has no mailbox." });
    refuse = { status: 503, code: "ServiceUnavailable" };
    expect(await readAll()).not.toHaveProperty("reconnect");
  });

  it("only takes a time as the place to carry on from", async () => {
    expect(await readMail("ana", ["outlook"], null, "outlook:2026-01-01T00:00:00Z or true")).toHaveProperty("error");
    expect(calls).toEqual([]);
  });
});
