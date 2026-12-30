import "server-only";
import { and, eq } from "drizzle-orm";
import { headers } from "next/headers";
import { currentUser, getAuth } from "./auth";
import { accountActive, ComposioError, composioConfigured, proxyGet, type GoogleApp } from "./composio";
import { connectedAccount } from "./connections";
import { getDb, schema } from "./db";
import { receiptText, type MailPart } from "./email";
import type { CalendarEvent } from "./stylist/occasion";
import { GOOGLE_SCOPES } from "./google-scopes";

/** Google is not connected, the permission was unticked, or access has expired. */
export class GoogleAccessError extends Error {}

/** The site's own Google project does not have this service switched on, which the person cannot fix. */
export class GoogleSetupError extends Error {}

const { account } = schema;

async function googleAccount() {
  const accounts = await (await getAuth()).api.listUserAccounts({ headers: await headers() });
  return accounts.find((a) => a.providerId === "google");
}

/** A valid access token; Better Auth refreshes it when it has expired. */
async function token(): Promise<string> {
  try {
    const account = await googleAccount();
    if (account) {
      const { accessToken } = await (await getAuth()).api.getAccessToken({ body: { accountId: account.id }, headers: await headers() });
      if (accessToken) return accessToken;
    }
  } catch (error) {
    console.error("Google token unavailable", error instanceof Error ? error.message : error);
  }
  throw new GoogleAccessError("Google is not connected");
}

/** Whether someone signs in with Google. Those who don't are never sent there without asking for it. */
export async function hasGoogle(userId: string): Promise<boolean> {
  const rows = await (await getDb()).select({ id: account.id }).from(account).where(and(eq(account.userId, userId), eq(account.providerId, "google")));
  return rows.length > 0;
}

/** Whether DressUp can read this service for the signed-in person. */
export async function googleConnected(app: GoogleApp): Promise<boolean> {
  if (composioConfigured()) {
    const user = await currentUser();
    return Boolean(user && (await connectedAccount(user.id, app)));
  }
  // Google lets people untick individual permissions, so check what was actually granted.
  const user = await currentUser();
  if (!user) return false;
  const [row] = await (await getDb()).select({ granted: account.granted }).from(account)
    .where(and(eq(account.userId, user.id), eq(account.providerId, "google")));
  return Boolean(row?.granted?.split(" ").includes(GOOGLE_SCOPES[app]));
}

type Get = <T>(url: string, params: [string, string][]) => Promise<T>;

/** Google also answers 403 when it is asked too often, which reconnecting would not fix. */
function check(status: number, body: unknown) {
  if (status === 403 && /SERVICE_DISABLED|accessNotConfigured/.test(JSON.stringify(body) ?? "")) throw new GoogleSetupError("This Google service is switched off");
  if (status === 401 || (status === 403 && !/rateLimitExceeded|quotaExceeded/i.test(JSON.stringify(body) ?? ""))) {
    throw new GoogleAccessError(`Google refused access (${status})`);
  }
  if (status < 200 || status >= 300) throw new Error(`Google returned ${status}`);
}

/** Reads through Composio when it is set up, otherwise straight from Google. */
async function reader(app: GoogleApp): Promise<Get> {
  if (composioConfigured()) {
    const user = await currentUser();
    const accountId = user && (await connectedAccount(user.id, app));
    if (!accountId) throw new GoogleAccessError("Google is not connected");
    return async <T>(url: string, params: [string, string][]) => {
      try {
        const { status, data } = await proxyGet(user.id, accountId, url, params);
        check(status, data);
        return data as T;
      } catch (error) {
        // Composio refuses requests for an account that has lapsed or been withdrawn.
        if (error instanceof ComposioError && error.status < 500 && ![401, 429].includes(error.status) && !(await accountActive(accountId))) {
          throw new GoogleAccessError("The connection is no longer active");
        }
        throw error;
      }
    };
  }
  const accessToken = await token();
  return async <T>(url: string, params: [string, string][]) => {
    const res = await fetch(`${url}?${new URLSearchParams(params)}`, {
      headers: { authorization: `Bearer ${accessToken}` },
      signal: AbortSignal.timeout(15_000),
      cache: "no-store",
    });
    const body: unknown = await res.json().catch(() => null);
    check(res.status, body);
    return body as T;
  };
}

// Shops word subjects freely ("Your Acme order is confirmed"), so match words rather than phrases.
// Requiring a garment word in the message keeps out food, travel and software. Shipping notices repeat the order.
const PURCHASE =
  '(subject:(order OR purchase OR receipt) subject:(confirmation OR confirmed OR thanks OR "thank you" OR received OR placed OR receipt OR "got your order") -subject:(shipped OR shipping OR delivered OR delivery))';
const RETURN = "subject:(return OR returned OR returns OR refund OR refunded OR exchange OR exchanged OR cancelled OR canceled)";
const GARMENTS =
  "{shirt shirts tee t-shirt polo blouse sweater cardigan hoodie jacket coat blazer suit pants pant jeans chino chinos trousers leggings shorts skirt dress sneakers shoes boots}";
const receiptQuery = (since: string) => `${since} -category:promotions -from:me {${PURCHASE} ${RETURN}} ${GARMENTS}`;

const GMAIL = "https://gmail.googleapis.com/gmail/v1/users/me/messages";

export async function listReceipts(since: string, pageToken?: string) {
  const get = await reader("gmail");
  const params: [string, string][] = [["q", receiptQuery(since)], ["maxResults", "8"]];
  if (pageToken) params.push(["pageToken", pageToken]);
  const page = await get<{ messages?: { id: string }[]; nextPageToken?: string }>(GMAIL, params);
  return { ids: (page.messages ?? []).map((m) => m.id), nextPageToken: page.nextPageToken, read: (id: string) => readReceipt(get, id) };
}

async function readReceipt(get: Get, id: string) {
  const message = await get<{
    internalDate: string;
    payload: MailPart & { headers: { name: string; value: string }[] };
  }>(`${GMAIL}/${encodeURIComponent(id)}`, [["format", "full"]]);
  const header = (name: string) => message.payload.headers.find((h) => h.name.toLowerCase() === name)?.value ?? "";
  return {
    from: header("from"),
    subject: header("subject"),
    date: new Date(Number(message.internalDate)).toISOString().slice(0, 10),
    text: receiptText(message.payload),
  };
}

/** Kept in memory for a few minutes, never stored: the home page asks on every visit, and Composio counts each request. */
const recent = new Map<string, { at: number; events: CalendarEvent[] }>();
const KEEP_MS = 10 * 60_000;

export async function eventsOn(day: string, timezone: string): Promise<CalendarEvent[]> {
  const user = await currentUser();
  const account = user && composioConfigured() ? await connectedAccount(user.id, "googlecalendar") : null;
  // The account is part of the key, so nothing is remembered past a disconnection.
  const key = [user?.id, account, day, timezone].join("|");
  const now = Date.now();
  for (const [k, v] of recent) if (now - v.at > KEEP_MS) recent.delete(k);
  const kept = recent.get(key);
  if (kept) return kept.events;
  const events = await readEvents(day, timezone);
  recent.set(key, { at: now, events });
  return events;
}

async function readEvents(day: string, timezone: string): Promise<CalendarEvent[]> {
  // Ask for a day either side in UTC, then keep what falls on this day in the user's own time zone.
  const at = Date.parse(`${day}T00:00:00Z`);
  const get = await reader("googlecalendar");
  const result = await get<{
    items?: {
      summary?: string;
      status?: string;
      start?: { date?: string; dateTime?: string };
      end?: { date?: string };
      attendees?: { self?: boolean; responseStatus?: string }[];
    }[];
  }>("https://www.googleapis.com/calendar/v3/calendars/primary/events", [
    ["timeMin", new Date(at - 14 * 3600_000).toISOString()],
    ["timeMax", new Date(at + 38 * 3600_000).toISOString()],
    ["singleEvents", "true"],
    ["orderBy", "startTime"],
    ["timeZone", timezone],
    ["maxResults", "50"],
  ]);
  return (result.items ?? []).flatMap((e): CalendarEvent[] => {
    if (!e.summary || e.status === "cancelled") return [];
    if (e.attendees?.some((a) => a.self && a.responseStatus === "declined")) return [];
    if (e.start?.date) {
      return e.start.date <= day && day < (e.end?.date ?? e.start.date + "~")
        ? [{ title: e.summary, allDay: true, start: null }]
        : [];
    }
    if (!e.start?.dateTime) return [];
    const local = new Intl.DateTimeFormat("sv-SE", { timeZone: timezone, dateStyle: "short", timeStyle: "short" }).format(
      new Date(e.start.dateTime),
    );
    return local.slice(0, 10) === day ? [{ title: e.summary, allDay: false, start: local.slice(11, 16) }] : [];
  });
}
