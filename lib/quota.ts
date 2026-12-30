import "server-only";
import { and, eq, sql } from "drizzle-orm";
import { getDb, schema } from "./db";

const { aiUse } = schema;

/** What one person can use in a calendar month. `look` is pictures of outfits: two a day. `picture` is one for each garment, about $5 at most. Enough for a first import of three years of orders and a year of photos. */
export const MONTHLY = { mail: 1000, photo: 1000, style: 400, look: 62, sense: 300, picture: 150 };
export type Quota = keyof typeof MONTHLY;
export const OVER = {
  mail: "You've reached this month's limit for reading emails and receipts. It starts again next month.",
  style: "",
  sense: "",
  look: "You've had this month's realistic pictures. New ones start again next month.",
  picture: "You've had this month's pictures of your clothes. The rest are made next month.",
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

/** Returns what was counted for something that was refused before it cost anything. */
export async function giveBack(userId: string, kind: Quota, n: number, now = new Date()) {
  await (await getDb()).update(aiUse).set({ used: sql`greatest(0, ${aiUse.used} - ${n})` })
    .where(and(eq(aiUse.userId, userId), eq(aiUse.month, now.toISOString().slice(0, 7)), eq(aiUse.kind, kind)));
}
