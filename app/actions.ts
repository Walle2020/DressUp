"use server";

import { randomUUID } from "node:crypto";
import { and, eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getGarments, getImportHistory, getProfile } from "@/lib/data";
import { isDay, isTimezone } from "@/lib/dates";
import { getDb, schema } from "@/lib/db";
import type { Garment } from "@/lib/db/schema";
import { trustedImage } from "@/lib/email";
import { canUseAi } from "@/lib/env";
import { extractFromPhoto, extractFromReceipt, type ExtractedItem, type ExtractedReceiptItem } from "@/lib/extract";
import { GoogleAccessError, listReceipts } from "@/lib/google";
import { reconcile } from "@/lib/receipts";
import { SAMPLE } from "@/lib/sample";
import { findPlace } from "@/lib/stylist/weather";
import { isColor, isKind, KINDS } from "@/lib/wardrobe";

const { garment, importedEmail, profile, wear } = schema;
type NewGarment = typeof garment.$inferInsert;

const refresh = () => revalidatePath("/", "layout");
const AI_OFF = "Reading receipts and photos is not switched on for this account. You can still add clothes by hand.";
export async function loadSample() {
  const user = await requireUser();
  const db = await getDb();
  if ((await getGarments(user.id)).length === 0) {
    await db.insert(garment).values(
      SAMPLE.map((s): NewGarment => ({
        id: randomUUID(),
        userId: user.id,
        name: s.name,
        kind: s.kind,
        color: s.color,
        warmth: s.warmth ?? KINDS[s.kind].warmth,
        formality: s.formality ?? KINDS[s.kind].formality,
        waterproof: s.waterproof ?? false,
        source: "sample",
        status: "owned",
      })),
    );
  }
  refresh();
}

export async function clearSample() {
  const user = await requireUser();
  await (await getDb()).delete(garment).where(and(eq(garment.userId, user.id), eq(garment.source, "sample")));
  refresh();
}

export async function setTimezone(timezone: string) {
  const user = await requireUser();
  const current = await getProfile(user.id);
  if (current.city || !isTimezone(timezone)) return;
  await (await getDb()).update(profile).set({ timezone }).where(eq(profile.userId, user.id));
  refresh();
}

export type FormState = { error?: string; saved?: string } | null;

export async function saveSettings(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const current = await getProfile(user.id);
  const city = String(form.get("city") ?? "").trim().slice(0, 100);
  const workFormality = Number(form.get("workFormality"));
  const units = form.get("units") === "C" ? "C" : "F";
  const shop = form.get("shopFor");
  const shopFor = shop === "men" || shop === "women" ? shop : "all";

  let place = {};
  let error: string | undefined;
  if (city && city !== current.city) {
    try {
      const found = await findPlace(city);
      if (found) place = found;
      else error = `No city matches "${city}". Check the spelling. Your other settings are saved.`;
    } catch (e) {
      console.error("City search failed", e);
      error = "The city search is not responding. Try the city again in a minute. Your other settings are saved.";
    }
  }
  await (await getDb())
    .update(profile)
    .set({ units, shopFor, workFormality: workFormality >= 1 && workFormality <= 5 ? Math.round(workFormality) : 3, ...place })
    .where(eq(profile.userId, user.id));
  refresh();
  return error ? { error } : { saved: "Settings saved" };
}

export async function saveGarment(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const id = String(form.get("id") ?? "");
  const name = String(form.get("name") ?? "").trim().slice(0, 80);
  const kind = form.get("kind");
  const color = form.get("color");
  if (!name) return { error: "Give it a name you'll recognise." };
  if (!isKind(kind) || !isColor(color)) return { error: "Choose a type and a colour." };
  const number = (field: string, min: number, max: number, fallback: number) => {
    const raw = form.get(field);
    const n = raw === null || raw === "" ? NaN : Number(raw);
    return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
  };
  const values = {
    name,
    kind,
    color,
    brand: String(form.get("brand") ?? "").trim().slice(0, 60) || null,
    warmth: number("warmth", 0, 5, KINDS[kind].warmth),
    formality: number("formality", 1, 5, KINDS[kind].formality),
    waterproof: form.get("waterproof") === "on",
  };
  const db = await getDb();
  if (id) await db.update(garment).set(values).where(and(eq(garment.id, id), eq(garment.userId, user.id)));
  else await db.insert(garment).values({ id: randomUUID(), userId: user.id, source: "manual", status: "owned", ...values });
  refresh();
  redirect("/wardrobe");
}

export async function removeGarment(id: string) {
  const user = await requireUser();
  await (await getDb()).delete(garment).where(and(eq(garment.id, String(id)), eq(garment.userId, user.id)));
  refresh();
  redirect("/wardrobe");
}

/** Keeps the chosen imports. "Not mine" deletes the item; the email stays marked as read. */
export async function reviewGarments(ids: string[], keep: boolean) {
  const user = await requireUser();
  if (!Array.isArray(ids) || !ids.length) return;
  const mine = and(eq(garment.userId, user.id), eq(garment.status, "review"), inArray(garment.id, ids.map(String)));
  const db = await getDb();
  if (keep) await db.update(garment).set({ status: "owned" }).where(mine);
  else await db.delete(garment).where(mine);
  refresh();
}

type Details = { source: NewGarment["source"]; image: (item: ExtractedItem) => string | null };

/** Saves what one email, receipt or photo means for the wardrobe, and updates `known` to match. */
async function saveImport(
  userId: string, known: Garment[], items: ExtractedReceiptItem[], day: string | null, details: Details, messageId?: string,
): Promise<{ found: number; returned: number }> {
  const today = new Date().toISOString().slice(0, 10);
  const { add, flag, drop } = reconcile(known, items, day ?? today, day !== null);
  const rows = add.map(({ item, status, purchasedOn, returnedOn }): NewGarment => {
    const { name, brand, kind, color, warmth, formality, waterproof, product, shade, orderNumber } = item;
    return {
      id: randomUUID(), userId, name, brand, kind, color, warmth, formality, waterproof, product, shade, orderNumber,
      imageUrl: details.image(item), source: details.source, status, purchasedOn, returnedOn,
    };
  });
  const saved = await (await getDb()).transaction(async (tx) => {
    if (drop.length) await tx.delete(garment).where(and(eq(garment.userId, userId), inArray(garment.id, drop)));
    // Goes back to review rather than disappearing: the match could be wrong.
    for (const { id, returnedOn } of flag) {
      await tx.update(garment).set({ returnedOn, status: "review" }).where(and(eq(garment.id, id), eq(garment.userId, userId)));
    }
    if (messageId) await tx.insert(importedEmail).values({ userId, messageId }).onConflictDoNothing();
    return rows.length ? tx.insert(garment).values(rows).returning() : [];
  });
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

export type ImportResult = { error: string } | { found: number; returned: number; checked: number; failed: number; next?: string };

/** Reads one page of receipts. The browser calls this repeatedly, so it can show progress and be stopped. */
export async function scanGmail(pageToken?: string): Promise<ImportResult> {
  const user = await requireUser();
  if (!canUseAi(user)) return { error: AI_OFF };
  const db = await getDb();
  try {
    const page = await listReceipts(pageToken);
    const done = page.ids.length
      ? await db.select({ id: importedEmail.messageId }).from(importedEmail)
          .where(and(eq(importedEmail.userId, user.id), inArray(importedEmail.messageId, page.ids)))
      : [];
    const fresh = page.ids.filter((id) => !done.some((d) => d.id === id));
    const read = await Promise.allSettled(
      fresh.map(async (id) => {
        const mail = await page.read(id);
        const items = mail.text ? await extractFromReceipt(`From: ${mail.from}\nSubject: ${mail.subject}\n\n${mail.text}`) : [];
        return { id, mail, items };
      }),
    );
    const known = await getImportHistory(user.id);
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
      const saved = await saveImport(user.id, known, items, mail.date, { source: "gmail", image: (i) => trustedImage(i.imageUrl, mail.text) }, id);
      found += saved.found;
      returned += saved.returned;
    }
    // One bad receipt should not stop the scan, but a whole batch failing means the service is down.
    if (failed >= 3 && failed === fresh.length) {
      return { error: "The receipts were found but could not be read. Try again in a few minutes." };
    }
    refresh();
    return { found, returned, checked: page.ids.length, failed, next: page.nextPageToken };
  } catch (error) {
    if (error instanceof GoogleAccessError) return { error: "Google access has expired or was not granted. Connect Google again." };
    console.error("Gmail scan failed", error);
    return { error: "Gmail is not responding. Try again in a few minutes." };
  }
}

export async function importReceiptText(text: string): Promise<ImportResult> {
  const user = await requireUser();
  if (!canUseAi(user)) return { error: AI_OFF };
  const receipt = String(text).trim().slice(0, 16_000);
  if (receipt.length < 20) return { error: "Paste the whole receipt, including the item names." };
  return importOne(user.id, "receipt", () => extractFromReceipt(receipt), null);
}

export async function importPhoto(photoBase64: string, thumbnail: string): Promise<ImportResult> {
  const user = await requireUser();
  if (!canUseAi(user)) return { error: AI_OFF };
  const validThumb = /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(thumbnail) && thumbnail.length < 120_000;
  if (!/^[A-Za-z0-9+/=]+$/.test(photoBase64) || !validThumb) return { error: "That photo could not be read. Try a different one." };
  return importOne(user.id, "photo", async () => {
    const items = await extractFromPhoto(photoBase64);
    return items.map((i) => ({ ...i, product: null, shade: null, orderNumber: null, returned: false }));
  }, thumbnail);
}

async function importOne(
  userId: string, source: "receipt" | "photo", extract: () => Promise<ExtractedReceiptItem[]>, image: string | null,
): Promise<ImportResult> {
  try {
    const items = await extract();
    const saved = await saveImport(userId, await getImportHistory(userId), items, null, { source, image: () => image });
    refresh();
    return { ...saved, checked: 1, failed: 0 };
  } catch (error) {
    console.error("Import failed", error);
    return { error: "That could not be read just now. Try again in a minute." };
  }
}

export async function chooseOutfit(day: string, garmentIds: string[]) {
  const user = await requireUser();
  if (!isDay(day) || !Array.isArray(garmentIds) || !garmentIds.length) return;
  const db = await getDb();
  const owned = await db.select({ id: garment.id }).from(garment)
    .where(and(eq(garment.userId, user.id), eq(garment.status, "owned"), inArray(garment.id, garmentIds.map(String))));
  if (!owned.length) return;
  const ids = owned.map((g) => g.id);
  await db.insert(wear).values({ userId: user.id, day, garmentIds: ids })
    .onConflictDoUpdate({ target: [wear.userId, wear.day], set: { garmentIds: ids } });
  refresh();
}

export async function clearOutfit(day: string) {
  const user = await requireUser();
  if (!isDay(day)) return;
  await (await getDb()).delete(wear).where(and(eq(wear.userId, user.id), eq(wear.day, day)));
  refresh();
}
