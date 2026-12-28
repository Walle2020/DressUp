import "server-only";
import { headers } from "next/headers";
import { getAuth } from "./auth";
import { receiptText, type MailPart } from "./email";
import type { CalendarEvent } from "./stylist/occasion";
import { GOOGLE_SCOPES } from "./google-scopes";

/** Google is not connected, the permission was unticked, or access has expired. */
export class GoogleAccessError extends Error {}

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

export async function googleConnected(): Promise<boolean> {
  // Google lets people untick individual permissions, so check what was actually granted.
  const scopes = (await googleAccount())?.scopes ?? [];
  return GOOGLE_SCOPES.every((s) => scopes.includes(s));
}

async function get<T>(accessToken: string, url: string, params: [string, string][]): Promise<T> {
  const res = await fetch(`${url}?${new URLSearchParams(params)}`, {
    headers: { authorization: `Bearer ${accessToken}` },
    signal: AbortSignal.timeout(15_000),
    cache: "no-store",
  });
  if (res.status === 401 || res.status === 403) throw new GoogleAccessError(`Google refused access (${res.status})`);
  if (!res.ok) throw new Error(`Google returned ${res.status}`);
  return res.json() as Promise<T>;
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
  const accessToken = await token();
  const params: [string, string][] = [["q", receiptQuery(since)], ["maxResults", "8"]];
  if (pageToken) params.push(["pageToken", pageToken]);
  const page = await get<{ messages?: { id: string }[]; nextPageToken?: string }>(accessToken, GMAIL, params);
  return { ids: (page.messages ?? []).map((m) => m.id), nextPageToken: page.nextPageToken, read: (id: string) => readReceipt(accessToken, id) };
}

async function readReceipt(accessToken: string, id: string) {
  const message = await get<{
    internalDate: string;
    payload: MailPart & { headers: { name: string; value: string }[] };
  }>(accessToken, `${GMAIL}/${encodeURIComponent(id)}`, [["format", "full"]]);
  const header = (name: string) => message.payload.headers.find((h) => h.name.toLowerCase() === name)?.value ?? "";
  return {
    from: header("from"),
    subject: header("subject"),
    date: new Date(Number(message.internalDate)).toISOString().slice(0, 10),
    text: receiptText(message.payload),
  };
}

export async function eventsOn(day: string, timezone: string): Promise<CalendarEvent[]> {
  // Ask for a day either side in UTC, then keep what falls on this day in the user's own time zone.
  const at = Date.parse(`${day}T00:00:00Z`);
  const result = await get<{
    items?: {
      summary?: string;
      status?: string;
      start?: { date?: string; dateTime?: string };
      end?: { date?: string };
      attendees?: { self?: boolean; responseStatus?: string }[];
    }[];
  }>(await token(), "https://www.googleapis.com/calendar/v3/calendars/primary/events", [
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
