import "server-only";
import { randomUUID } from "node:crypto";
import { and, eq, inArray } from "drizzle-orm";
import { getImportHistory } from "./data";
import { getDb, schema } from "./db";
import type { Garment } from "./db/schema";
import { trustedImage } from "./email";
import { extractFromReceipt, type ExtractedItem, type ExtractedReceiptItem } from "./extract";
import { GoogleAccessError, GoogleSetupError, listReceipts } from "./google";
import { mailSince, type ImportResult } from "./mail";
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

/** Reads one page of order emails, skipping any already read. */
export async function readMail(userId: string, through: Date | null, pageToken?: string): Promise<ImportResult> {
  const db = await getDb();
  try {
    const page = await listReceipts(mailSince(through), pageToken);
    const done = page.ids.length
      ? await db.select({ id: importedEmail.messageId }).from(importedEmail)
          .where(and(eq(importedEmail.userId, userId), inArray(importedEmail.messageId, page.ids)))
      : [];
    const fresh = page.ids.filter((id) => !done.some((d) => d.id === id));
    if (!(await useQuota(userId, "mail", fresh.length))) return { error: OVER.mail };
    const read = await Promise.allSettled(
      fresh.map(async (id) => {
        const mail = await page.read(id);
        const items = mail.text ? await extractFromReceipt(`From: ${mail.from}\nSubject: ${mail.subject}\n\n${mail.text}`) : [];
        return { id, mail, items };
      }),
    );
    const known = await getImportHistory(userId);
    let found = 0;
    let returned = 0;
    let failed = 0;
    for (const result of read) {
      if (result.status === "rejected") {
        if (result.reason instanceof GoogleAccessError) throw result.reason;
        console.error("Receipt could not be read", result.reason);
        failed++;
        continue;
      }
      const { id, mail, items } = result.value;
      const saved = await saveImport(userId, known, items, mail.date, { source: "gmail", image: (i) => trustedImage(i.imageUrl, mail.text) }, id);
      found += saved.found;
      returned += saved.returned;
    }
    // One bad receipt should not stop the scan, but a whole batch failing means the service is down.
    if (failed >= 3 && failed === fresh.length) {
      return { error: "The receipts were found but could not be read. Try again in a few minutes." };
    }
    return { found, returned, checked: page.ids.length, failed, next: page.nextPageToken };
  } catch (error) {
    if (error instanceof GoogleAccessError) return { error: "Google access has expired. Connect Gmail again.", reconnect: true };
    console.error("Gmail scan failed", error);
    if (error instanceof GoogleSetupError) return { error: "This site cannot read Gmail yet. Its owner needs to enable the Gmail API in Google Cloud." };
    return { error: "Gmail is not responding. Try again in a few minutes." };
  }
}
