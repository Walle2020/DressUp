import "server-only";
import { and, asc, eq, getTableColumns, gte, ne, sql } from "drizzle-orm";
import { getDb, schema } from "./db";
import type { Profile } from "./db/schema";
import { slotOf, type Kind } from "./wardrobe";

const { garment, profile, verdict, wear } = schema;

export async function getProfile(userId: string): Promise<Profile> {
  const db = await getDb();
  await db.insert(profile).values({ userId }).onConflictDoNothing();
  const [row] = await db.select().from(profile).where(eq(profile.userId, userId));
  return row;
}

// Photos are stored in the row. Pages get a short address instead, so a big wardrobe stays a small page.
const listed = {
  ...getTableColumns(garment),
  imageUrl: sql<string | null>`case when ${garment.imageUrl} like 'data:%' then '/api/picture/' || ${garment.id} || '?v=' || left(md5(${garment.imageUrl}), 8) else ${garment.imageUrl} end`,
  cutout: sql<string | null>`case when ${garment.cutout} like 'data:%' then '/api/picture/' || ${garment.id} || '?cut=' || left(md5(${garment.cutout}), 8) else ${garment.cutout} end`,
};

/** Pictures from the owner's photos that still show whoever was wearing the clothes. */
export const uncut = (garments: { id: string; imageUrl: string | null; cutout: string | null; pattern: string; kind: Kind }[]) =>
  garments.flatMap((g) => (g.cutout === null && g.imageUrl?.startsWith("/api/picture/") ? [{ id: g.id, src: g.imageUrl, plain: g.pattern === "plain", worn: slotOf(g) === "bottom" ? ("bottom" as const) : ("top" as const) }] : []));

export async function getGarments(userId: string) {
  const db = await getDb();
  return db.select(listed).from(garment).where(and(eq(garment.userId, userId), ne(garment.status, "returned"))).orderBy(asc(garment.createdAt), asc(garment.name));
}

/** Whether there is a wardrobe to look at yet, rather than only imports waiting to be seen. */
export async function hasClothes(userId: string) {
  const db = await getDb();
  return (await db.select({ id: garment.id }).from(garment).where(and(eq(garment.userId, userId), eq(garment.status, "owned"))).limit(1)).length > 0;
}

/** Whether someone has saved clothes of their own. Until then, the site opens on the landing page. */
export async function hasWardrobe(userId: string) {
  const db = await getDb();
  const own = and(eq(garment.userId, userId), eq(garment.status, "owned"), ne(garment.source, "sample"));
  return (await db.select({ id: garment.id }).from(garment).where(own).limit(1)).length > 0;
}

/** Includes returns still waiting for their purchase, which only the importer needs. */
export async function getImportHistory(userId: string) {
  const db = await getDb();
  return db.select().from(garment).where(eq(garment.userId, userId));
}

export async function getVerdicts(userId: string, since: string) {
  const db = await getDb();
  return db.select().from(verdict).where(and(eq(verdict.userId, userId), gte(verdict.day, since)));
}

export async function getWears(userId: string, since: string) {
  const db = await getDb();
  return db.select().from(wear).where(and(eq(wear.userId, userId), gte(wear.day, since)));
}
