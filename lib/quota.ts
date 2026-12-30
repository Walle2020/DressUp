import "server-only";
import { sql } from "drizzle-orm";
import { getDb, schema } from "./db";

const { aiUse } = schema;

/** What one person can have read in a calendar month. Enough for a first import of three years of orders and a year of photos. */
export const MONTHLY = { mail: 1000, photo: 1000, style: 400 };
export type Quota = keyof typeof MONTHLY;
export const OVER = {
  mail: "You've reached this month's limit for reading emails and receipts. It starts again next month.",
  style: "",
  photo: "You've reached this month's limit for reading photos. It starts again next month.",
};

/** Counts `n` reads if they fit in what is left. One statement, so side-by-side requests cannot overshoot. */
export async function useQuota(userId: string, kind: Quota, n: number, now = new Date()): Promise<boolean> {
  if (n <= 0) return true;
  if (n > MONTHLY[kind]) return false;
  const rows = await (await getDb()).insert(aiUse).values({ userId, month: now.toISOString().slice(0, 7), kind, used: n })
    .onConflictDoUpdate({
      target: [aiUse.userId, aiUse.month, aiUse.kind],
      set: { used: sql`${aiUse.used} + ${n}` },
      setWhere: sql`${aiUse.used} + ${n} <= ${MONTHLY[kind]}`,
    }).returning();
  return rows.length > 0;
}
