import "server-only";
import { and, eq } from "drizzle-orm";
import { accountActive, dropAccount, proxyGet, startLink, type GoogleApp } from "./composio";
import { getDb, schema } from "./db";

const { connection } = schema;
const mine = (userId: string, app: GoogleApp) => and(eq(connection.userId, userId), eq(connection.app, app));

async function find(userId: string, app: GoogleApp) {
  const [row] = await (await getDb()).select().from(connection).where(mine(userId, app));
  return row;
}

export const connectedAccount = async (userId: string, app: GoogleApp) => (await find(userId, app))?.accountId ?? null;

/** Returns the address where the person approves access. */
export async function beginConnection(userId: string, app: GoogleApp, callback: string) {
  const { url, accountId } = await startLink(userId, app, callback);
  await (await getDb()).insert(connection).values({ userId, app, pendingId: accountId })
    .onConflictDoUpdate({ target: [connection.userId, connection.app], set: { pendingId: accountId } });
  return url;
}

/** The Google address an account belongs to. */
async function ownerOf(userId: string, app: GoogleApp, accountId: string) {
  const url = app === "gmail" ? "https://gmail.googleapis.com/gmail/v1/users/me/profile" : "https://www.googleapis.com/calendar/v3/calendars/primary";
  const { status, data } = await proxyGet(userId, accountId, url);
  const { emailAddress, id } = (data ?? {}) as { emailAddress?: string; id?: string };
  const email = app === "gmail" ? emailAddress : id;
  if (status !== 200 || !email) throw new Error(`Google would not say whose account this is (${status})`);
  return email;
}

export type Outcome = "connected" | "failed" | "other";

/**
 * Accepts a connection when the person returns from approving it.
 * An approval link works for anyone who opens it, so someone could start one and send it to a stranger.
 * Only an account with the same address as the signed-in person is accepted. Any other is removed.
 */
export async function finishConnection(user: { id: string; email: string }, app: GoogleApp, returnedId: string | null): Promise<Outcome> {
  const row = await find(user.id, app);
  const pending = row?.pendingId;
  if (!pending || pending !== returnedId) return "failed";
  const db = await getDb();
  if (!(await accountActive(pending))) return "failed";
  if ((await ownerOf(user.id, app, pending)).toLowerCase() !== user.email.toLowerCase()) {
    await dropAccount(pending);
    await db.update(connection).set({ pendingId: null }).where(mine(user.id, app));
    return "other";
  }
  await db.update(connection).set({ accountId: pending, pendingId: null }).where(mine(user.id, app));
  // The connection this one replaces is no longer needed. Leaving it behind does no harm.
  if (row.accountId && row.accountId !== pending) await dropAccount(row.accountId).catch((e) => console.error("Old connection not removed", e));
  return "connected";
}

export async function disconnect(userId: string, app: GoogleApp) {
  const row = await find(userId, app);
  if (row?.accountId) await dropAccount(row.accountId);
  await (await getDb()).delete(connection).where(mine(userId, app));
}

/** Deletes someone and everything they have here. Connections go first, so none is left behind if Composio cannot be reached. */
export async function deleteUser(userId: string) {
  const db = await getDb();
  for (const row of await db.select().from(connection).where(eq(connection.userId, userId))) {
    if (row.accountId) await dropAccount(row.accountId);
    if (row.pendingId) await dropAccount(row.pendingId);
  }
  await db.delete(schema.user).where(eq(schema.user.id, userId));
}
