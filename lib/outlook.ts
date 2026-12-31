import "server-only";
import { createHash } from "node:crypto";
import { bodyText, sentOn } from "./email";
import { isOrder } from "./orders";
import { accessToken } from "./tokens";

// Hotmail and Outlook.com mail, through Microsoft Graph. It only reads, and leaves emails marked as they were.

/** Microsoft is not connected, or the permission was withdrawn or has expired. */
export class OutlookAccessError extends Error {}
/** A Microsoft account without a mailbox. */
export class NoMailboxError extends Error {}

const ME = "https://graph.microsoft.com/v1.0/me";
/** Microsoft allows four requests at a time to one mailbox. */
const AT_ONCE = 4;
/** Emails looked through in one request, and requests made before answering the browser. */
const LOOK = 500;
const MOST_LOOKS = 6;
/** Orders handed over at a time, so there is progress to show. */
const BATCH = 8;

type Get = <T>(path: string, params: Record<string, string>) => Promise<T>;
interface Listed { id: string; subject?: string; receivedDateTime: string; internetMessageId?: string; parentFolderId?: string }
interface Opened { subject?: string; from?: { emailAddress?: { name?: string; address?: string } }; sentDateTime?: string; receivedDateTime: string; body?: { contentType?: string; content?: string } }

export async function outlookReader(): Promise<Get> {
  const token = await accessToken("microsoft");
  if (!token) throw new OutlookAccessError("Microsoft is not connected");
  return async <T>(path: string, params: Record<string, string>) => {
    const res = await fetch(`${ME}${path}?${new URLSearchParams(params)}`, {
      headers: { authorization: `Bearer ${token}`, prefer: 'IdType="ImmutableId"' },
      signal: AbortSignal.timeout(20_000),
      cache: "no-store",
    });
    const body = (await res.json().catch(() => null)) as { error?: { code?: string } } | null;
    if (res.ok) return body as T;
    if (/Mailbox(NotEnabled|NotFound|NotSupported)/i.test(body?.error?.code ?? "")) throw new NoMailboxError("No mailbox");
    if (res.status === 401 || res.status === 403) throw new OutlookAccessError(`Microsoft refused access (${res.status})`);
    throw new Error(`Microsoft returned ${res.status} ${body?.error?.code ?? ""}`);
  };
}

/** Folders with mail nobody received, or threw away. */
const LEAVE = ["deleteditems", "junkemail", "sentitems", "drafts"];
const second = (m: Listed) => `${m.receivedDateTime.slice(0, 19)}Z`;

export interface OutlookRef { key: string; id: string }

/**
 * The next few order emails, newest first. Microsoft cannot search the way Gmail does, so this looks through the subjects.
 * `before` says where to carry on, and is missing once everything since `since` has been looked through.
 */
export async function findOutlookOrders(get: Get, since: Date, before?: string): Promise<{ mails: OutlookRef[]; before?: string }> {
  const skip = new Set((await Promise.all(LEAVE.map((name) => get<{ id: string }>(`/mailFolders/${name}`, { $select: "id" }).then((f) => f.id, (error) => {
    if (error instanceof OutlookAccessError || error instanceof NoMailboxError) throw error;
    return null;
  })))).filter(Boolean));
  const mails: OutlookRef[] = [];
  for (let looks = 0; looks < MOST_LOOKS; looks++) {
    const { value } = await get<{ value: Listed[] }>("/messages", {
      $filter: `receivedDateTime ge ${since.toISOString()}${before ? ` and receivedDateTime lt ${before}` : ""}`,
      $orderby: "receivedDateTime desc", $top: String(LOOK), $select: "id,subject,receivedDateTime,internetMessageId,parentFolderId",
    });
    // Several can arrive in one second. On a full page the last second may be cut short, so it is left for the next look.
    const full = value.length >= LOOK;
    const whole = full ? value.filter((m) => second(m) !== second(value[value.length - 1])) : value;
    let reached = before;
    for (const m of whole.length ? whole : value) {
      if (mails.length >= BATCH && second(m) !== reached) return { mails, before: reached };
      reached = second(m);
      if (!isOrder(m.subject ?? "") || skip.has(m.parentFolderId ?? "")) continue;
      mails.push({ key: `outlook:${createHash("sha256").update(m.internetMessageId || m.id).digest("hex").slice(0, 40)}`, id: m.id });
    }
    if (!full) return { mails };
    before = reached;
    if (mails.length >= BATCH) break;
  }
  return { mails, before };
}

/** Opens these emails. One that has gone or cannot be opened comes back without its contents. */
export async function openOutlook(get: Get, refs: OutlookRef[]) {
  const mails: { id: string; mail: { from: string; subject: string; date: string; text: string } | null }[] = [];
  for (let i = 0; i < refs.length; i += AT_ONCE) {
    mails.push(...await Promise.all(refs.slice(i, i + AT_ONCE).map(async ({ key, id }) => {
      try {
        const m = await get<Opened>(`/messages/${encodeURIComponent(id)}`, { $select: "subject,from,sentDateTime,receivedDateTime,body" });
        const from = m.from?.emailAddress;
        const html = m.body?.contentType?.toLowerCase() === "html";
        return { id: key, mail: {
          from: [from?.name, from?.address && `<${from.address}>`].filter(Boolean).join(" "),
          subject: m.subject ?? "", date: sentOn(m.sentDateTime, Date.parse(m.receivedDateTime)),
          text: bodyText(html ? m.body!.content ?? "" : null, html ? null : m.body?.content ?? ""),
        } };
      } catch (error) {
        if (error instanceof OutlookAccessError) throw error;
        console.error("Outlook email could not be opened", error instanceof Error ? error.message : "");
        return { id: key, mail: null };
      }
    })));
  }
  return mails;
}
