"use server";

import { randomUUID } from "node:crypto";
import { and, eq, inArray, notInArray, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getGarments, getImportHistory, getProfile } from "@/lib/data";
import { isDay, isTimezone } from "@/lib/dates";
import { BASICS } from "@/lib/basics";
import { getDb, schema } from "@/lib/db";
import type { Garment, Profile } from "@/lib/db/schema";
import { doubles, repeats, swap } from "@/lib/doubles";
import { canUseAi } from "@/lib/env";
import { extractFromReceipt } from "@/lib/extract";
import { saveImport } from "@/lib/importer";
import type { ImportResult } from "@/lib/mail";
import { ComposioKeyError, composioConfigured, isGoogleApp } from "@/lib/composio";
import { beginConnection, deleteUser, disconnect } from "@/lib/connections";
import { OVER, useQuota } from "@/lib/quota";
import { isAgeRange, isSpend, isStyle, told } from "@/lib/person";
import { SAMPLE } from "@/lib/sample";
import { emailCode } from "@/lib/sign-in-code";
import { STAPLES } from "@/lib/stylist/gaps";
import { isFelt } from "@/lib/stylist/learn";
import { findPlace } from "@/lib/stylist/weather";
import { isSportShoe } from "@/lib/stylist/sense";
import { COLORS, isColor, isKind, isPattern, KINDS, slotOf, type Slot } from "@/lib/wardrobe";

const { garment, profile, verdict, wear } = schema;
type NewGarment = typeof garment.$inferInsert;

const refresh = () => revalidatePath("/", "layout");
const AI_OFF = "Sign in to read receipts and photos. You can still add clothes by hand.";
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
  await getProfile(user.id);
  refresh();
}

export async function clearSample() {
  const user = await requireUser();
  await (await getDb()).delete(garment).where(and(eq(garment.userId, user.id), eq(garment.source, "sample")));
  refresh();
}

/** Sends a sign-in code. Returns an error to show, or null when it is on its way. */
export async function sendCode(email: string): Promise<string | null> {
  const h = await headers();
  return emailCode(String(email), h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",")[0].trim() ?? "unknown");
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
  const units = form.get("units") === "C" ? "C" : "F";
  // A question left alone sends nothing, and stays a question.
  const { shopFor, runs, ageRange, style, spend, workFormality } = Object.fromEntries(form) as Record<string, string | undefined>;
  const answers = {
    ...((shopFor === "men" || shopFor === "women" || shopFor === "all") && { shopFor }),
    ...((runs === "cold" || runs === "hot" || runs === "average") && { runs }),
    ...((isAgeRange(ageRange) || ageRange === "") && { ageRange: ageRange || null }),
    ...((isStyle(style) || style === "") && { style: style || null }),
    ...(isSpend(spend) && { spend }),
    ...(/^[1-5]$/.test(workFormality ?? "") && { workFormality: Number(workFormality) }),
  };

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
      ...told(current, answers),
      ...place,
    })
    .where(eq(profile.userId, user.id));
  refresh();
  if (error) return { error };
  return { saved: "Settings saved" };
}

/** The one thing Today has to ask for. Everything else can wait for the You page. */
export async function saveCity(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const city = String(form.get("city") ?? "").trim().slice(0, 100);
  if (!city) return { error: "Type your city." };
  try {
    const place = await findPlace(city);
    if (!place) return { error: `No city matches "${city}". Check the spelling.` };
    await getProfile(user.id);
    await (await getDb()).update(profile).set(place).where(eq(profile.userId, user.id));
  } catch (error) {
    console.error("City search failed", error);
    return { error: "The city search is not responding. Try again in a minute." };
  }
  refresh();
  return null;
}

export async function setShopFor(shopFor: Profile["shopFor"]) {
  const user = await requireUser();
  if (!["women", "men", "all"].includes(shopFor)) return;
  await (await getDb()).update(profile).set(told(await getProfile(user.id), { shopFor })).where(eq(profile.userId, user.id));
  refresh();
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
  const everyday = form.get("everyday") === "on";
  // A new color replaces the exact shade that was worked out for the old one.
  const hex = sql<string>`case when ${garment.color} = ${color} and ${garment.hex} is not null then ${garment.hex} else ${COLORS[color].hex} end`;
  const accent = sql<string>`case when ${garment.color} = ${color} then ${garment.accent} else '' end`;
  // A picture of how it was described before no longer fits. One is made again.
  const same = sql`${garment.name} = ${name} and ${garment.kind} = ${kind} and ${garment.color} = ${color} and ${garment.pattern} = ${values.pattern}`;
  const picture = sql<string | null>`case when ${same} or ${garment.picture} = '' then ${garment.picture} end`;
  const pictureTries = sql<number>`case when ${same} then ${garment.pictureTries} else 0 end`;
  if (id) await db.update(garment).set({ ...values, everyday, hex, accent, picture, pictureTries }).where(and(eq(garment.id, id), eq(garment.userId, user.id)));
  else await db.insert(garment).values({ id: randomUUID(), userId: user.id, source: "manual", status: "owned", ...values, everyday: everyday && !isSportShoe(values), hex: COLORS[color].hex });
  refresh();
  redirect("/wardrobe");
}

/** For a cut-out that looks odd, because of how they stood or what they carried. */
export async function showDrawing(id: string) {
  const user = await requireUser();
  await (await getDb()).update(garment).set({ cutout: "", picture: "" }).where(and(eq(garment.id, id), eq(garment.userId, user.id)));
  revalidatePath("/", "layout");
}

export async function removeGarment(id: string) {
  const user = await requireUser();
  await (await getDb()).delete(garment).where(and(eq(garment.id, String(id)), eq(garment.userId, user.id)));
  refresh();
  redirect("/wardrobe");
}

type Tx = Parameters<Parameters<Awaited<ReturnType<typeof getDb>>["transaction"]>[0]>[0];

/** Two pieces turn out to be one. Keeps `keptId`, with whatever the other one knew. */
async function join(tx: Tx, userId: string, pieceId: string, keptId: string, sure: boolean) {
  const mine = (id: string) => and(eq(garment.id, id), eq(garment.userId, userId));
  if (pieceId === keptId) return;
  const [piece] = await tx.select().from(garment).where(mine(pieceId));
  const [kept] = await tx.select().from(garment).where(mine(keptId));
  if (!piece || !kept) return;
  // When DressUp only thinks they are the same, a picture has to match in type and color too.
  const picture = !kept.imageUrl && piece.imageUrl && (sure || (piece.kind === kept.kind && piece.color === kept.color));
  await tx.update(garment).set({
    seen: kept.seen + piece.seen,
    status: [piece.status, kept.status].includes("owned") ? "owned" : kept.status,
    brand: kept.brand ?? piece.brand,
    apart: [...new Set([...kept.apart, ...piece.apart])],
    ...(picture && { imageUrl: piece.imageUrl, cutout: piece.cutout }),
  }).where(mine(kept.id));
  // Days it was worn, and outfits turned down, now count for the one that stays.
  if (piece.status === "owned") {
    for (const w of await tx.select().from(wear).where(eq(wear.userId, userId))) {
      if (w.garmentIds.includes(piece.id)) await tx.update(wear).set({ garmentIds: swap(w.garmentIds, piece.id, kept.id) }).where(and(eq(wear.userId, userId), eq(wear.day, w.day)));
    }
    for (const v of await tx.select().from(verdict).where(eq(verdict.userId, userId))) {
      if (v.garmentIds.includes(piece.id)) await tx.update(verdict).set({ garmentIds: swap(v.garmentIds, piece.id, kept.id), garmentId: v.garmentId === piece.id ? kept.id : v.garmentId }).where(eq(verdict.id, v.id));
    }
  }
  await tx.delete(garment).where(mine(piece.id));
}

/** The owner says two pieces are one. */
export async function joinGarments(pieceId: string, keptId: string) {
  const user = await requireUser();
  await (await getDb()).transaction((tx) => join(tx, user.id, String(pieceId), String(keptId), true));
  refresh();
}

/** They look alike, and both are in the closet. */
export async function keepBoth(pieceId: string) {
  const user = await requireUser();
  const all = await getGarments(user.id);
  // Everything it could have been, including any that did not fit on the screen.
  const doubt = doubles(all, all.length).find((d) => d.piece.id === pieceId);
  if (!doubt) return;
  await (await getDb()).update(garment).set({ apart: [...new Set([...doubt.piece.apart, ...doubt.candidates.map((c) => c.id)])] })
    .where(and(eq(garment.id, doubt.piece.id), eq(garment.userId, user.id)));
  refresh();
}

/** Settles waiting pieces. Those in `keep` are saved, repeats among the rest join what they repeat, and the others go. */
async function settle(userId: string, all: Garment[], shown: string[], keep: string[]) {
  const waiting = and(eq(garment.userId, userId), eq(garment.status, "review"));
  const first = !all.some((g) => g.status === "owned" && g.source !== "sample");
  const same = repeats(all).filter((r) => shown.includes(r.extra.id));
  await (await getDb()).transaction(async (tx) => {
    const into = new Map<string, string>();
    const now = (id: string): string => (into.has(id) ? now(into.get(id)!) : id);
    for (const { extra, from, into: kept } of same) {
      if (keep.includes(extra.id)) {
        // Saved after all, so it is not asked about again.
        const others = doubles(all, all.length).flatMap((d) => (d.piece.id === extra.id ? d.candidates : d.candidates.some((c) => c.id === extra.id) ? [d.piece] : []));
        await tx.update(garment).set({ apart: [...new Set([...extra.apart, ...others.map((g) => g.id)])] }).where(and(waiting, eq(garment.id, extra.id)));
        continue;
      }
      const target = now(kept.id);
      await join(tx, userId, from.id, target, false);
      into.set(from.id, target);
    }
    // Imports that arrived after the page was opened are not in `shown`, so they stay for next time.
    await tx.delete(garment).where(and(waiting, inArray(garment.id, shown), keep.length ? notInArray(garment.id, keep) : undefined));
    if (keep.length) await tx.update(garment).set({ status: "owned" }).where(and(waiting, inArray(garment.id, keep)));
    // The example clothes have done their job once someone has their own.
    if (keep.length) await tx.delete(garment).where(and(eq(garment.userId, userId), eq(garment.source, "sample")));
  });
  refresh();
  // The first time, go straight to what it was all for.
  redirect(first && keep.length ? "/today" : "/wardrobe");
}

export async function finishReview(form: FormData) {
  const user = await requireUser();
  const shown = form.getAll("shown").map(String);
  const keep = form.getAll("keep").map(String).filter((id) => shown.includes(id));
  if (shown.length) await settle(user.id, await getGarments(user.id), shown, keep);
}

/** Saves everything new in one tap, leaving out repeats and likely returns. */
export async function acceptNew() {
  const user = await requireUser();
  const all = await getGarments(user.id);
  const again = new Set(repeats(all).map((r) => r.extra.id));
  const waiting = all.filter((g) => g.status === "review");
  if (waiting.length) await settle(user.id, all, waiting.map((g) => g.id), waiting.filter((g) => !again.has(g.id) && !g.returnedOn).map((g) => g.id));
}

export async function addBasics(form: FormData) {
  const user = await requireUser();
  const wanted = new Set(form.getAll("basic").map(String));
  const own = (await getGarments(user.id)).filter((g) => g.source !== "sample");
  const owned = new Set(own.map((g) => g.name));
  const before = own.some((g) => g.status === "owned");
  const rows = BASICS.flatMap(([, items]) => items).filter((b) => wanted.has(b.name) && !owned.has(b.name));
  if (rows.length) {
    const db = await getDb();
    // As with a review, someone's own clothes replace the example ones.
    await db.delete(garment).where(and(eq(garment.userId, user.id), eq(garment.source, "sample")));
    await db.insert(garment).values(rows.map((b): NewGarment => ({
      id: randomUUID(), userId: user.id, name: b.name, kind: b.kind, color: b.color,
      warmth: b.warmth ?? KINDS[b.kind].warmth, formality: b.formality ?? KINDS[b.kind].formality, waterproof: b.waterproof ?? false, hex: COLORS[b.color].hex,
      source: "manual", status: "owned",
    })));
  }
  refresh();
  // Enough to wear for the first time? Then straight to what it was all for.
  const all = await getGarments(user.id);
  const has = (...slots: Slot[]) => slots.every((slot) => all.some((g) => g.status === "owned" && slotOf(g) === slot));
  redirect(rows.length && !before && has("shoes") && (has("dress") || has("top", "bottom")) ? "/today" : "/wardrobe");
}

/** For a suggestion that turns out to be in the wardrobe already, just not catalogued. */
export async function ownStaple(name: string) {
  const user = await requireUser();
  const s = STAPLES.find((x) => x.name === name);
  if (!s) return;
  await (await getDb()).insert(garment).values({
    id: randomUUID(), userId: user.id, name: s.name, kind: s.kind, color: s.color, pattern: s.pattern ?? "plain",
    warmth: s.warmth ?? KINDS[s.kind].warmth, formality: s.formality ?? KINDS[s.kind].formality, waterproof: s.waterproof ?? false, hex: COLORS[s.color].hex,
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
    .onConflictDoUpdate({ target: [wear.userId, wear.day], set: { garmentIds: ids, felt: null } });
  refresh();
}

export async function rateOutfit(day: string, felt: string) {
  const user = await requireUser();
  if (!isDay(day) || !isFelt(felt)) return;
  await (await getDb()).update(wear).set({ felt }).where(and(eq(wear.userId, user.id), eq(wear.day, day)));
  refresh();
}

export async function clearOutfit(day: string) {
  const user = await requireUser();
  if (!isDay(day)) return;
  await (await getDb()).delete(wear).where(and(eq(wear.userId, user.id), eq(wear.day, day)));
  refresh();
}
