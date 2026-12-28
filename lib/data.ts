import "server-only";
import { and, asc, eq, gte, ne } from "drizzle-orm";
import { getDb, schema } from "./db";
import type { Profile } from "./db/schema";

const { garment, profile, wear } = schema;

export async function getProfile(userId: string): Promise<Profile> {
  const db = await getDb();
  await db.insert(profile).values({ userId }).onConflictDoNothing();
  const [row] = await db.select().from(profile).where(eq(profile.userId, userId));
  return row;
}

export async function getGarments(userId: string) {
  const db = await getDb();
  return db.select().from(garment).where(and(eq(garment.userId, userId), ne(garment.status, "returned"))).orderBy(asc(garment.createdAt), asc(garment.name));
}

/** Includes returns still waiting for their purchase, which only the importer needs. */
export async function getImportHistory(userId: string) {
  const db = await getDb();
  return db.select().from(garment).where(eq(garment.userId, userId));
}

export async function getWears(userId: string, since: string) {
  const db = await getDb();
  return db.select().from(wear).where(and(eq(wear.userId, userId), gte(wear.day, since)));
}
