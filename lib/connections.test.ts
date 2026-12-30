import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import * as schema from "./db/schema";

const h = vi.hoisted(() => ({ db: undefined as unknown, user: { id: "ana", email: "ana@example.com" } }));
vi.mock("server-only", () => ({}));
vi.mock("./db", async () => ({ getDb: async () => h.db, schema: await import("./db/schema") }));
vi.mock("./auth", () => ({ currentUser: async () => h.user, getAuth: vi.fn() }));
vi.mock("next/headers", () => ({ headers: vi.fn() }));

import { eq } from "drizzle-orm";
import { ComposioKeyError } from "./composio";
import { beginConnection, connectedAccount, deleteUser, disconnect, finishConnection } from "./connections";
import { eventsOn, GoogleAccessError, listReceipts } from "./google";
import { MONTHLY, useQuota } from "./quota";

let db: ReturnType<typeof drizzle<typeof schema>>;
/** A stand-in for Composio: accounts by id, and what Google answers through the proxy. */
let accounts: Record<string, { status: string; email: string }>;
let google: (url: string) => { status: number; data: unknown } | number;
let sent: { method: string; path: string; body?: Record<string, unknown> }[];
let next = 0;

beforeAll(async () => {
  db = drizzle(new PGlite(), { schema });
  await migrate(db, { migrationsFolder: "drizzle" });
  h.db = db;
  await db.insert(schema.user).values([{ id: "ana", name: "Ana", email: "ana@example.com" }, { id: "eve", name: "Eve", email: "eve@example.com" }]);
}, 30_000);

beforeEach(async () => {
  vi.stubEnv("USE_COMPOSIO", "true");
  vi.stubEnv("COMPOSIO_API_KEY", "test");
  await db.delete(schema.connection);
  await db.delete(schema.aiUse);
  accounts = {};
  sent = [];
  google = () => ({ status: 200, data: {} });
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
  vi.stubGlobal("fetch", async (input: string, init: RequestInit) => {
    const path = input.replace("https://backend.composio.dev/api/v3.1", "");
    const body = init.body ? JSON.parse(String(init.body)) : undefined;
    sent.push({ method: init.method!, path, body });
    if (path === "/tool_router/session") return json({ session_id: "s1" });
    if (path.endsWith("/link")) {
      const id = `ca_${++next}`;
      accounts[id] = { status: "INITIATED", email: "" };
      return json({ redirect_url: `https://connect.example/${id}`, connected_account_id: id });
    }
    if (path === "/tools/execute/proxy") {
      const { email } = accounts[body.connected_account_id] ?? {};
      if (/profile$|calendars\/primary$/.test(body.endpoint)) return json({ status: 200, data: { emailAddress: email, id: email } });
      const answer = google(body.endpoint);
      return typeof answer === "number" ? json({ error: {} }, answer) : json(answer);
    }
    const id = path.split("/")[2];
    if (!accounts[id]) return json({}, 404);
    if (init.method === "DELETE") { delete accounts[id]; return json({ success: true }); }
    return json({ status: accounts[id].status });
  });
});

const ana = { id: "ana", email: "ana@example.com" };
async function start(userId = "ana", app: "gmail" | "googlecalendar" = "gmail") {
  return (await beginConnection(userId, app, "https://site.example/api/connect")).split("/").pop()!;
}
const approve = (id: string, email: string) => { accounts[id] = { status: "ACTIVE", email }; };

describe("connecting an account", () => {
  it("accepts the signed-in person's own account, for either service", async () => {
    for (const app of ["gmail", "googlecalendar"] as const) {
      const id = await start("ana", app);
      expect(await connectedAccount("ana", app)).toBeNull();
      approve(id, "Ana@example.com");
      expect(await finishConnection(ana, app, id)).toBe("connected");
      expect(await connectedAccount("ana", app)).toBe(id);
    }
  });

  it("refuses and removes an account that belongs to someone else", async () => {
    // Eve starts a link and gets Ana to approve it.
    const id = await start("eve");
    approve(id, "ana@example.com");
    expect(await finishConnection({ id: "eve", email: "eve@example.com" }, "gmail", id)).toBe("other");
    expect(await connectedAccount("eve", "gmail")).toBeNull();
    expect(accounts[id]).toBeUndefined();
  });

  it("ignores an account the person did not start, or has not approved", async () => {
    const id = await start("eve");
    approve(id, "eve@example.com");
    expect(await finishConnection(ana, "gmail", id)).toBe("failed");
    const own = await start();
    expect(await finishConnection(ana, "gmail", own)).toBe("failed");
    expect(await finishConnection(ana, "gmail", null)).toBe("failed");
    expect(await connectedAccount("ana", "gmail")).toBeNull();
  });

  it("keeps the old account until a new one is approved, then removes it", async () => {
    const old = await start();
    approve(old, ana.email);
    await finishConnection(ana, "gmail", old);
    const fresh = await start();
    expect(await connectedAccount("ana", "gmail")).toBe(old);
    approve(fresh, ana.email);
    await finishConnection(ana, "gmail", fresh);
    expect(await connectedAccount("ana", "gmail")).toBe(fresh);
    expect(accounts[old]).toBeUndefined();
    await disconnect("ana", "gmail");
    expect(accounts).toEqual({});
  });
});

describe("deleting an account", () => {
  it("removes connections and data, and keeps both if Composio cannot be reached", async () => {
    const bob = { id: "bob", email: "bob@example.com" };
    await db.insert(schema.user).values({ ...bob, name: "Bob" });
    const id = await start("bob");
    approve(id, bob.email);
    await finishConnection(bob, "gmail", id);
    await useQuota("bob", "mail", 1);
    const users = () => db.select().from(schema.user).where(eq(schema.user.id, "bob"));
    const normal = globalThis.fetch;
    vi.stubGlobal("fetch", async () => new Response("{}", { status: 500 }));
    await expect(deleteUser("bob")).rejects.toThrow("500");
    expect(await users()).toHaveLength(1);
    vi.stubGlobal("fetch", normal);
    await deleteUser("bob");
    expect(await users()).toHaveLength(0);
    expect(await db.select().from(schema.connection)).toHaveLength(0);
    expect(accounts[id]).toBeUndefined();
  });
});

describe("reading through Composio", () => {
  const connect = async (app: "gmail" | "googlecalendar") => {
    const id = await start("ana", app);
    approve(id, ana.email);
    await finishConnection(ana, app, id);
    return id;
  };

  it("asks for order emails as their owner", async () => {
    const id = await connect("gmail");
    google = (url) => url.endsWith("/messages")
      ? { status: 200, data: { messages: [{ id: "m1" }], nextPageToken: "p2" } }
      : { status: 200, data: { internalDate: "1767225600000", payload: { headers: [{ name: "From", value: "shop" }], mimeType: "text/plain", body: { data: Buffer.from("One shirt").toString("base64url") } } } };
    const page = await listReceipts("newer_than:3y", "p1");
    expect(page).toMatchObject({ ids: ["m1"], nextPageToken: "p2" });
    expect(await page.read("m1")).toMatchObject({ from: "shop", text: "One shirt", date: "2026-01-01" });
    const list = sent.find((s) => String(s.body?.endpoint).endsWith("/messages"))!.body!;
    expect(list).toMatchObject({ user_id: "ana", connected_account_id: id, method: "GET" });
    expect(list.parameters).toContainEqual({ name: "pageToken", value: "p1", type: "query" });
  });

  it("reads the calendar", async () => {
    await connect("googlecalendar");
    google = () => ({ status: 200, data: { items: [{ summary: "Interview", start: { dateTime: "2026-12-29T15:00:00Z" } }] } });
    expect(await eventsOn("2026-12-29", "UTC")).toEqual([{ title: "Interview", allDay: false, start: "15:00" }]);
    // Looking again soon does not ask again.
    const asked = sent.length;
    await eventsOn("2026-12-29", "UTC");
    expect(sent.length).toBe(asked);
  });

  it("asks to reconnect only when access is really gone", async () => {
    await expect(listReceipts("x")).rejects.toThrow(GoogleAccessError);
    const id = await connect("gmail");
    google = () => ({ status: 401, data: {} });
    await expect(listReceipts("x")).rejects.toThrow(GoogleAccessError);
    google = () => ({ status: 403, data: { error: { errors: [{ reason: "userRateLimitExceeded" }] } } });
    await expect(listReceipts("x")).rejects.not.toThrow(GoogleAccessError);
    google = () => 400;
    await expect(listReceipts("x")).rejects.not.toThrow(GoogleAccessError);
    accounts[id].status = "EXPIRED";
    await expect(listReceipts("x")).rejects.toThrow(GoogleAccessError);
  });
});

describe("being asked to slow down", () => {
  it("waits as long as Composio says, then carries on", async () => {
    const normal = globalThis.fetch;
    let refusals = 1;
    vi.stubGlobal("fetch", async (input: string, init: RequestInit) =>
      refusals-- > 0 ? new Response("{}", { status: 429, headers: { "retry-after": "0" } }) : normal(input, init));
    expect(await start()).toMatch(/^ca_/);
    vi.stubGlobal("fetch", async () => new Response("{}", { status: 429, headers: { "retry-after": "60" } }));
    await expect(start()).rejects.toThrow("429");
  });
});

describe("monthly limit", () => {
  it("stops at the limit, per person, per kind and per month", async () => {
    const now = new Date("2026-12-10T00:00:00Z");
    expect(await useQuota("ana", "mail", MONTHLY.mail - 1, now)).toBe(true);
    expect(await useQuota("ana", "mail", 2, now)).toBe(false);
    expect(await useQuota("ana", "mail", 1, now)).toBe(true);
    expect(await useQuota("ana", "mail", 1, now)).toBe(false);
    expect(await useQuota("ana", "photo", 4, now)).toBe(true);
    expect(await useQuota("eve", "mail", 1, now)).toBe(true);
    expect(await useQuota("ana", "mail", 1, new Date("2027-01-01T00:00:00Z"))).toBe(true);
  });
});

describe("the site's own key", () => {
  it("says so when Composio refuses it, and names the right kind of key", async () => {
    vi.stubGlobal("fetch", async () => new Response("{}", { status: 401 }));
    await expect(start()).rejects.toThrow("Project keys start with ak_");
    vi.stubEnv("COMPOSIO_API_KEY", "ak_old");
    await expect(start()).rejects.toThrow("Create a new project key");
    await expect(start()).rejects.toThrow(ComposioKeyError);
  });
  it("ignores spaces and quotation marks pasted with it", async () => {
    const normal = globalThis.fetch;
    let used = "";
    vi.stubGlobal("fetch", async (input: string, init: RequestInit) => {
      used = new Headers(init.headers).get("x-api-key")!;
      return normal(input, init);
    });
    vi.stubEnv("COMPOSIO_API_KEY", ' "ak_pasted" ');
    await start();
    expect(used).toBe("ak_pasted");
  });
});
