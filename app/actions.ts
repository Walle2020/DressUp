"use server";

import { randomUUID } from "node:crypto";
import { and, eq, inArray, notInArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getGarments, getImportHistory, getProfile } from "@/lib/data";
import { isDay, isTimezone } from "@/lib/dates";
import { BASICS } from "@/lib/basics";
import { getDb, schema } from "@/lib/db";
import type { Garment } from "@/lib/db/schema";
import { canUseAi } from "@/lib/env";
import { extractFromReceipt } from "@/lib/extract";
import { saveImport } from "@/lib/importer";
import type { ImportResult } from "@/lib/mail";
import { ComposioKeyError, composioConfigured, isGoogleApp } from "@/lib/composio";
import { beginConnection, deleteUser, disconnect } from "@/lib/connections";
import { OVER, useQuota } from "@/lib/quota";
import { isAgeRange, isSpend, isStyle } from "@/lib/person";
import { SAMPLE } from "@/lib/sample";
import { STAPLES } from "@/lib/stylist/gaps";
import { isReason } from "@/lib/stylist/learn";
import { isOccasion } from "@/lib/stylist/occasion";
import { findPlace } from "@/lib/stylist/weather";
import { isColor, isKind, isPattern, KINDS } from "@/lib/wardrobe";

const { garment, profile, verdict, wear } = schema;
type NewGarment = typeof garment.$inferInsert;

const refresh = () => revalidatePath("/", "layout");
const AI_OFF = "Sign in with Google to read receipts and photos. You can still add clothes by hand.";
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
  // The sample is for looking around, so it skips the questions.
  await getProfile(user.id);
  await db.update(profile).set({ onboarded: true }).where(eq(profile.userId, user.id));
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
  const runs = form.get("runs");
  const age = form.get("ageRange");
  const style = form.get("style");
  const spend = form.get("spend");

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
    .set({
      units,
      shopFor,
      ageRange: isAgeRange(age) ? age : null,
      style: isStyle(style) ? style : null,
      spend: isSpend(spend) ? spend : null,
      runs: runs === "cold" || runs === "hot" ? runs : "average",
      onboarded: true,
      workFormality: workFormality >= 1 && workFormality <= 5 ? Math.round(workFormality) : 3,
      ...place,
    })
    .where(eq(profile.userId, user.id));
  refresh();
  if (error) return { error };
  if (form.get("next") === "add") redirect("/wardrobe/add");
  return { saved: "Settings saved" };
}

export async function saveGarment(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const id = String(form.get("id") ?? "");
  const name = String(form.get("name") ?? "").trim().slice(0, 80);
  const kind = form.get("kind");
  const color = form.get("color");
  if (!name) return { error: "Give it a name you'll recognise." };
  if (!isKind(kind) || !isColor(color)) return { error: "Choose a type and a color." };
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
    pattern: isPattern(form.get("pattern")) ? (form.get("pattern") as Garment["pattern"]) : ("plain" as const),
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

/** Settles the imports that were on screen: ticked ones are kept, the rest removed. */
export async function finishReview(form: FormData) {
  const user = await requireUser();
  const shown = form.getAll("shown").map(String);
  const keep = form.getAll("keep").map(String).filter((id) => shown.includes(id));
  if (!shown.length) return;
  const waiting = and(eq(garment.userId, user.id), eq(garment.status, "review"));
  await (await getDb()).transaction(async (tx) => {
    // Imports that arrived after the page was opened are not in `shown`, so they stay for next time.
    await tx.delete(garment).where(and(waiting, inArray(garment.id, shown), keep.length ? notInArray(garment.id, keep) : undefined));
    if (keep.length) await tx.update(garment).set({ status: "owned" }).where(and(waiting, inArray(garment.id, keep)));
  });
  refresh();
  redirect("/wardrobe");
}

export async function addBasics(form: FormData) {
  const user = await requireUser();
  const wanted = new Set(form.getAll("basic").map(String));
  const owned = new Set((await getGarments(user.id)).map((g) => g.name));
  const rows = BASICS.flatMap(([, items]) => items).filter((b) => wanted.has(b.name) && !owned.has(b.name));
  if (rows.length) {
    await (await getDb()).insert(garment).values(rows.map((b): NewGarment => ({
      id: randomUUID(), userId: user.id, name: b.name, kind: b.kind, color: b.color,
      warmth: b.warmth ?? KINDS[b.kind].warmth, formality: b.formality ?? KINDS[b.kind].formality, waterproof: b.waterproof ?? false,
      source: "manual", status: "owned",
    })));
  }
  refresh();
  redirect("/wardrobe");
}

/** For a suggestion that turns out to be in the wardrobe already, just not catalogued. */
export async function ownStaple(name: string) {
  const user = await requireUser();
  const s = STAPLES.find((x) => x.name === name);
  if (!s) return;
  await (await getDb()).insert(garment).values({
    id: randomUUID(), userId: user.id, name: s.name, kind: s.kind, color: s.color, pattern: s.pattern ?? "plain",
    warmth: s.warmth ?? KINDS[s.kind].warmth, formality: s.formality ?? KINDS[s.kind].formality, waterproof: s.waterproof ?? false,
    source: "manual", status: "owned",
  });
  refresh();
}

export async function setMailAuto(on: boolean) {
  const user = await requireUser();
  await (await getDb()).update(profile).set({ mailAuto: on === true }).where(eq(profile.userId, user.id));
  refresh();
}

/** Returns the address where Google asks for permission. */
export async function connectGoogle(app: string): Promise<{ url: string } | { error: string }> {
  const user = await requireUser();
  if (user.isAnonymous) return { error: "Sign in with Google first." };
  if (!composioConfigured() || !isGoogleApp(app)) return { error: "This connection is not set up." };
  // Come back to the address in use, since that is where the person is signed in.
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const origin = `${h.get("x-forwarded-proto") ?? "http"}://${host}`;
  try {
    return { url: await beginConnection(user.id, app, `${origin}/api/connect?app=${app}`) };
  } catch (error) {
    console.error("Connection not started", error);
    if (error instanceof ComposioKeyError) return { error: "This site isn't set up to connect to Google yet. Its owner needs to replace the Composio key." };
    return { error: "The connection did not start. Try again in a minute." };
  }
}

export async function disconnectGoogle(app: string) {
  const user = await requireUser();
  if (!composioConfigured() || !isGoogleApp(app)) return;
  await disconnect(user.id, app);
  refresh();
}

/** Returns an error to show, or nothing when the account is gone. */
export async function deleteAccount(): Promise<string | undefined> {
  const user = await requireUser();
  try {
    await deleteUser(user.id);
  } catch (error) {
    console.error("Account not deleted", error);
    return "Your account could not be deleted just now. Try again in a minute.";
  }
}

export async function importReceiptText(text: string): Promise<ImportResult> {
  const user = await requireUser();
  if (!canUseAi(user)) return { error: AI_OFF };
  const receipt = String(text).trim().slice(0, 16_000);
  if (receipt.length < 20) return { error: "Paste the whole receipt, including the item names." };
  if (!(await useQuota(user.id, "mail", 1))) return { error: OVER.mail };
  try {
    const items = await extractFromReceipt(receipt);
    const saved = await saveImport(user.id, await getImportHistory(user.id), items, null, { source: "receipt", image: () => null });
    refresh();
    return { ...saved, checked: 1, failed: 0 };
  } catch (error) {
    console.error("Receipt could not be read", error);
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

/** Records why an outfit was turned down, so the next ones are better. */
export async function turnDown(day: string, occasion: string, garmentIds: string[], reason: string, garmentId?: string) {
  const user = await requireUser();
  if (!isDay(day) || !isOccasion(occasion) || !isReason(reason) || !Array.isArray(garmentIds) || !garmentIds.length) return;
  await (await getDb()).insert(verdict).values({
    id: randomUUID(), userId: user.id, day, occasion, garmentIds: garmentIds.slice(0, 10).map(String), reason,
    garmentId: reason === "item" ? String(garmentId) : null,
  });
  refresh();
}

export async function clearOutfit(day: string) {
  const user = await requireUser();
  if (!isDay(day)) return;
  await (await getDb()).delete(wear).where(and(eq(wear.userId, user.id), eq(wear.day, day)));
  refresh();
}
