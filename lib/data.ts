import "server-only";
import { and, asc, eq, gte } from "drizzle-orm";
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
  return db.select().from(garment).where(eq(garment.userId, userId)).orderBy(asc(garment.createdAt), asc(garment.name));
}

export async function getWears(userId: string, since: string) {
  const db = await getDb();
  return db.select().from(wear).where(and(eq(wear.userId, userId), gte(wear.day, since)));
}
