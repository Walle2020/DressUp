import "server-only";
import { createHash } from "node:crypto";
import { text } from "node:stream/consumers";
import { connect } from "node:tls";
import { ImapFlow, type MessageStructureObject } from "imapflow";
import { bodyText, sentOn } from "./email";
import { appleNames, isOrder, SUBJECTS, worthReading, type MailRef } from "./orders";

// The password is used for one connection and forgotten. It is never saved, and nothing here logs it.

/** Apple did not accept the address and password. */
export class ICloudSignInError extends Error {}

const HOST = "imap.mail.me.com";
const PORT = 993;
const YEARS = 3;
/** Newest first, so a very full mailbox still gives a good start. */
const MOST = 500;
const MAX_FOLDERS = 40;
const MAX_BYTES = 400_000;

async function open(user: string, pass: string) {
  const client = new ImapFlow({
    host: HOST, port: PORT, secure: true, auth: { user, pass },
    logger: false, disableAutoIdle: true, connectionTimeout: 15_000, greetingTimeout: 10_000, socketTimeout: 45_000,
  });
  // Without a listener, a dropped connection would take the server down with it.
  client.on("error", () => {});
  try {
    await client.connect();
    return client;
  } catch (error) {
    client.close();
    throw error;
  }
}

async function withMailbox<T>(email: string, pass: string, work: (client: ImapFlow) => Promise<T>): Promise<T> {
  for (const name of appleNames(email)) {
    let client: ImapFlow;
    try {
      client = await open(name, pass);
    } catch (error) {
      if ((error as { authenticationFailed?: boolean }).authenticationFailed) continue;
      throw error;
    }
    try {
      return await work(client);
    } finally {
      await client.logout().catch(() => client.close());
    }
  }
  throw new ICloudSignInError("Apple did not accept the sign-in");
}

/** Throws unless Apple lets this address and password in. */
export const ownsMailbox = (email: string, pass: string) => withMailbox(email, pass, async () => true);

const keyOf = (id: string) => `icloud:${createHash("sha256").update(id).digest("hex").slice(0, 40)}`;

/** Order and return emails from the last three years, by subject. Opens nothing. */
export const findOrders = (email: string, pass: string): Promise<MailRef[]> => withMailbox(email, pass, async (client) => {
  const since = new Date();
  since.setFullYear(since.getFullYear() - YEARS);
  const found = new Map<string, MailRef & { at: number }>();
  for (const folder of (await client.list()).filter(worthReading).slice(0, MAX_FOLDERS)) {
    const lock = await client.getMailboxLock(folder.path, { readOnly: true }).catch(() => null);
    if (!lock) continue;
    try {
      const uids = (await client.search({ since, or: SUBJECTS.map((subject) => ({ subject })) }, { uid: true })) || [];
      if (!uids.length) continue;
      for (const m of await client.fetchAll(uids.slice(-4 * MOST), { envelope: true, internalDate: true }, { uid: true })) {
        if (!isOrder(m.envelope?.subject ?? "")) continue;
        const key = keyOf(m.envelope?.messageId || `${folder.path} ${m.uid}`);
        // The same email can sit in two folders.
        if (!found.has(key)) found.set(key, { key, folder: folder.path, uid: m.uid, at: +new Date(m.envelope?.date ?? m.internalDate ?? 0) });
      }
    } finally {
      lock.release();
    }
  }
  return [...found.values()].sort((a, b) => b.at - a.at).slice(0, MOST).map(({ key, folder, uid }) => ({ key, folder, uid }));
});

function partOf(node: MessageStructureObject | undefined, type: string): string | null {
  if (!node) return null;
  if (node.type === type && node.disposition !== "attachment") return node.part ?? "1";
  for (const child of node.childNodes ?? []) {
    const found = partOf(child, type);
    if (found) return found;
  }
  return null;
}

/** Opens these emails without marking them as read. One that has gone or cannot be opened comes back without its contents. */
export const readOrders = (email: string, pass: string, refs: MailRef[]) => withMailbox(email, pass, async (client) => {
  const mails: { id: string; mail: { from: string; subject: string; date: string; text: string } | null }[] = [];
  for (const folder of new Set(refs.map((r) => r.folder))) {
    const lock = await client.getMailboxLock(folder, { readOnly: true }).catch(() => null);
    for (const { key, uid } of refs.filter((r) => r.folder === folder)) {
      const mail = lock && (await one(client, uid).catch((error) => {
        console.error("iCloud email could not be opened", (error as { code?: string }).code ?? "");
        return null;
      }));
      mails.push({ id: key, mail });
    }
    lock?.release();
  }
  return mails;
});

async function one(client: ImapFlow, uid: number) {
  const m = await client.fetchOne(String(uid), { envelope: true, internalDate: true, bodyStructure: true }, { uid: true });
  if (!m) return null;
  const html = partOf(m.bodyStructure, "text/html");
  const part = html ?? partOf(m.bodyStructure, "text/plain");
  const { content } = part ? await client.download(String(uid), part, { uid: true, maxBytes: MAX_BYTES }) : {};
  const body = content ? await text(content) : "";
  const received = +new Date(m.internalDate ?? Date.now());
  const from = m.envelope?.from?.[0];
  return {
    from: [from?.name, from?.address && `<${from.address}>`].filter(Boolean).join(" "),
    subject: m.envelope?.subject ?? "",
    date: sentOn(m.envelope?.date?.toString(), received),
    text: html ? bodyText(body, null) : bodyText(null, body),
  };
}

let reached: { at: number; ok: boolean } | undefined;

/** Whether this server can reach Apple's mail server. Signs in to nothing, and asks at most every ten minutes. */
export async function canReachICloud(): Promise<boolean> {
  if (reached && Date.now() - reached.at < 600_000) return reached.ok;
  const ok = await new Promise<boolean>((done) => {
    const socket = connect({ host: HOST, port: PORT, servername: HOST });
    const end = (ok: boolean) => { socket.destroy(); done(ok); };
    socket.setTimeout(10_000, () => end(false));
    socket.once("error", () => end(false));
    socket.once("data", (greeting) => end(greeting.toString().startsWith("* OK")));
  });
  reached = { at: Date.now(), ok };
  return ok;
}
