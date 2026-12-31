import "server-only";
import { randomUUID } from "node:crypto";
import { and, eq, inArray } from "drizzle-orm";
import { getImportHistory } from "./data";
import { getDb, schema } from "./db";
import type { Garment } from "./db/schema";
import { trustedImage } from "./email";
import { extractFromReceipt, type ExtractedItem, type ExtractedReceiptItem } from "./extract";
import { GoogleAccessError, GoogleSetupError, listReceipts } from "./google";
import { mailFrom, mailSince, type ImportResult, type MailApp } from "./mail";
import { mentionsClothes } from "./orders";
import { findOutlookOrders, NoMailboxError, openOutlook, OutlookAccessError, outlookReader } from "./outlook";
import { OVER, useQuota } from "./quota";
import { reconcile } from "./receipts";

const { garment, importedEmail } = schema;
type NewGarment = typeof garment.$inferInsert;

type Details = { source: NewGarment["source"]; image: (item: ExtractedItem) => string | null };

/** Saves what one email, receipt or photo means for the wardrobe, and updates `known` to match. */
export async function saveImport(
  userId: string, known: Garment[], items: ExtractedReceiptItem[], day: string | null, details: Details, messageId?: string,
): Promise<{ found: number; returned: number }> {
  const today = new Date().toISOString().slice(0, 10);
  const { add, flag, drop } = reconcile(known, items, day ?? today, day !== null);
  const rows = add.map(({ item, status, purchasedOn, returnedOn }): NewGarment => {
    const { name, brand, kind, color, pattern, warmth, formality, waterproof, everyday, hex, product, shade, orderNumber } = item;
    return {
      id: randomUUID(), userId, name, brand, kind, color, pattern, warmth, formality, waterproof, everyday, hex, product, shade, orderNumber,
      imageUrl: details.image(item), source: details.source, status, purchasedOn, returnedOn,
    };
  });
  const saved = await (await getDb()).transaction(async (tx) => {
    // Two tabs can read the same email at once. Whoever records it first adds the clothes.
    if (messageId) {
      const first = await tx.insert(importedEmail).values({ userId, messageId }).onConflictDoNothing().returning();
      if (!first.length) return null;
    }
    if (drop.length) await tx.delete(garment).where(and(eq(garment.userId, userId), inArray(garment.id, drop)));
    // Goes back to review rather than disappearing: the match could be wrong.
    for (const { id, returnedOn } of flag) {
      await tx.update(garment).set({ returnedOn, status: "review" }).where(and(eq(garment.id, id), eq(garment.userId, userId)));
    }
    return rows.length ? tx.insert(garment).values(rows).returning() : [];
  });
  if (!saved) return { found: 0, returned: 0 };
  for (const k of known) {
    const hit = flag.find((f) => f.id === k.id);
    if (hit) Object.assign(k, { returnedOn: hit.returnedOn, status: "review" });
  }
  known.splice(0, known.length, ...known.filter((k) => !drop.includes(k.id)), ...saved);
  return {
    found: rows.filter((r) => r.status === "review").length,
    returned: flag.length + rows.filter((r) => r.status === "review" && r.returnedOn).length,
  };
}

interface Mail { from: string; subject: string; date: string; text: string }

/** Which of these emails have not been read before. */
export async function unread(userId: string, ids: string[]): Promise<string[]> {
  if (!ids.length) return [];
  const done = await (await getDb()).select({ id: importedEmail.messageId }).from(importedEmail)
    .where(and(eq(importedEmail.userId, userId), inArray(importedEmail.messageId, ids)));
  const seen = new Set(done.map((d) => d.id));
  return ids.filter((id) => !seen.has(id));
}

/** Reads the clothes in a few emails and saves them. */
async function takeIn(userId: string, ids: string[], open: (id: string) => Promise<Mail>, source: "gmail" | "receipt", worthIt = (_: Mail) => true) {
  const read = await Promise.allSettled(
    ids.map(async (id) => {
      const mail = await open(id);
      const items = mail.text && worthIt(mail) ? await extractFromReceipt(`From: ${mail.from}\nSubject: ${mail.subject}\n\n${mail.text}`) : [];
      return { id, mail, items };
    }),
  );
  const known = await getImportHistory(userId);
  const sum = { found: 0, returned: 0, failed: 0 };
  for (const result of read) {
    if (result.status === "rejected") {
      if (result.reason instanceof GoogleAccessError) throw result.reason;
      console.error("Receipt could not be read", result.reason);
      sum.failed++;
      continue;
    }
    const { id, mail, items } = result.value;
    const saved = await saveImport(userId, known, items, mail.date, { source, image: (i) => trustedImage(i.imageUrl, mail.text) }, id);
    sum.found += saved.found;
    sum.returned += saved.returned;
  }
  return sum;
}

/** One bad receipt should not stop the scan, but a whole batch failing means the service is down. */
const down = (failed: number, of: number) => failed >= 3 && failed === of;
const UNREADABLE = { error: "The receipts were found but could not be read. Try again in a few minutes." };

const OUTLOOK = "outlook:";
const GMAIL = "gmail:";

/** Reads the next few order emails, one mailbox after another, skipping any already read. `next` is what the last call returned. */
export async function readMail(userId: string, boxes: MailApp[], through: Date | null, next?: string): Promise<ImportResult> {
  if (next ? next.startsWith(OUTLOOK) : boxes[0] === "outlook") {
    const page = await readOutlook(userId, through, next?.slice(OUTLOOK.length));
    return "error" in page || page.next || !boxes.includes("gmail") ? page : { ...page, next: GMAIL };
  }
  return readGmail(userId, through, next?.replace(GMAIL, "") || undefined);
}

async function readOutlook(userId: string, through: Date | null, before?: string): Promise<ImportResult> {
  // It goes into a query, so it has to be a time and nothing else.
  if (before && !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(before)) return { error: "That could not be read." };
  try {
    const get = await outlookReader();
    const page = await findOutlookOrders(get, mailFrom(through), before);
    const fresh = new Set(await unread(userId, page.mails.map((m) => m.key)));
    const result = await readOpened(userId, await openOutlook(get, page.mails.filter((m) => fresh.has(m.key))));
    return "error" in result ? result : { ...result, checked: page.mails.length, next: page.before && OUTLOOK + page.before };
  } catch (error) {
    if (error instanceof OutlookAccessError) return { error: "Microsoft access has expired. Connect Hotmail or Outlook again.", reconnect: "outlook" };
    if (error instanceof NoMailboxError) return { error: "That Microsoft account has no mailbox." };
    console.error("Outlook scan failed", error);
    return { error: "Hotmail and Outlook are not responding. Try again in a few minutes." };
  }
}

async function readGmail(userId: string, through: Date | null, pageToken?: string): Promise<ImportResult> {
  try {
    const page = await listReceipts(mailSince(through), pageToken);
    const fresh = await unread(userId, page.ids);
    if (!(await useQuota(userId, "mail", fresh.length))) return { error: OVER.mail };
    const sum = await takeIn(userId, fresh, page.read, "gmail");
    return down(sum.failed, fresh.length) ? UNREADABLE : { ...sum, checked: page.ids.length, next: page.nextPageToken };
  } catch (error) {
    if (error instanceof GoogleAccessError) return { error: "Google access has expired. Connect Gmail again.", reconnect: "gmail" };
    console.error("Gmail scan failed", error);
    if (error instanceof GoogleSetupError) return { error: "This site cannot read Gmail yet. Its owner needs to enable the Gmail API in Google Cloud." };
    return { error: "Gmail is not responding. Try again in a few minutes." };
  }
}

/** Reads a few emails that are already open. Only those that mention clothes go to the AI and count towards the month. */
export async function readOpened(userId: string, mails: { id: string; mail: Mail | null }[]): Promise<ImportResult> {
  const opened = new Map(mails.flatMap(({ id, mail }) => (mail ? [[id, mail] as const] : [])));
  const worthIt = (m: Mail) => mentionsClothes(`${m.subject} ${m.text}`);
  if (!(await useQuota(userId, "mail", [...opened.values()].filter(worthIt).length))) return { error: OVER.mail };
  const sum = await takeIn(userId, [...opened.keys()], async (id) => opened.get(id)!, "receipt", worthIt);
  return down(sum.failed, opened.size) ? UNREADABLE : { ...sum, failed: sum.failed + mails.length - opened.size, checked: mails.length };
}
