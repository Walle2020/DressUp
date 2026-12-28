"use server";

import { randomUUID } from "node:crypto";
import { and, eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getGarments, getProfile } from "@/lib/data";
import { isDay, isTimezone } from "@/lib/dates";
import { getDb, schema } from "@/lib/db";
import { trustedImage } from "@/lib/email";
import { canUseAi } from "@/lib/env";
import { extractFromPhoto, extractFromReceipt, type ExtractedItem } from "@/lib/extract";
import { GoogleAccessError, listReceipts } from "@/lib/google";
import { SAMPLE } from "@/lib/sample";
import { findPlace } from "@/lib/stylist/weather";
import { isColor, isKind, KINDS } from "@/lib/wardrobe";

const { garment, importedEmail, profile, wear } = schema;
type NewGarment = typeof garment.$inferInsert;

const refresh = () => revalidatePath("/", "layout");
const AI_OFF = "Reading receipts and photos is not switched on for this account. You can still add clothes by hand.";
const fingerprint = (g: { kind: string; color: string; name: string; brand?: string | null }) =>
  [g.kind, g.color, g.brand ?? "", g.name].join("|").toLowerCase();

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

function toRows(
  userId: string,
  items: ExtractedItem[],
  known: Set<string>,
  extra: { source: NewGarment["source"]; purchasedOn?: string; image: (item: ExtractedItem) => string | null },
): NewGarment[] {
  return items.flatMap((item) => {
    const print = fingerprint(item);
    if (known.has(print)) return [];
    known.add(print);
    const { name, brand, kind, color, warmth, formality, waterproof } = item;
    return [{
      id: randomUUID(), userId, name, brand, kind, color, warmth, formality, waterproof,
      imageUrl: extra.image(item), source: extra.source, purchasedOn: extra.purchasedOn, status: "review" as const,
    }];
  });
}

export type ImportResult = { error: string } | { found: number; checked: number; failed: number; next?: string };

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
    const known = new Set((await getGarments(user.id)).map(fingerprint));
    let found = 0;
    let failed = 0;
    for (const result of read) {
      if (result.status === "rejected") {
        if (result.reason instanceof GoogleAccessError) throw result.reason;
        console.error("Receipt could not be read", result.reason);
        failed++;
        continue;
      }
      const { id, mail, items } = result.value;
      const rows = toRows(user.id, items, known, {
        source: "gmail", purchasedOn: mail.date, image: (i) => trustedImage(i.imageUrl, mail.text),
      });
      await db.transaction(async (tx) => {
        if (rows.length) await tx.insert(garment).values(rows);
        await tx.insert(importedEmail).values({ userId: user.id, messageId: id }).onConflictDoNothing();
      });
      found += rows.length;
    }
    // One bad receipt should not stop the scan, but a whole batch failing means the service is down.
    if (failed >= 3 && failed === fresh.length) {
      return { error: "The receipts were found but could not be read. Try again in a few minutes." };
    }
    refresh();
    return { found, checked: page.ids.length, failed, next: page.nextPageToken };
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
  return importOne(user.id, "photo", () => extractFromPhoto(photoBase64), thumbnail);
}

async function importOne(
  userId: string, source: "receipt" | "photo", extract: () => Promise<ExtractedItem[]>, image: string | null,
): Promise<ImportResult> {
  try {
    const items = await extract();
    const known = new Set((await getGarments(userId)).map(fingerprint));
    const rows = toRows(userId, items, known, { source, image: () => image });
    if (rows.length) await (await getDb()).insert(garment).values(rows);
    refresh();
    return { found: rows.length, checked: 1, failed: 0 };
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
