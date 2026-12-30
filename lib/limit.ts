import "server-only";
import { createHmac } from "node:crypto";
import { and, count, eq, gt, lt } from "drizzle-orm";
import { getDb, schema } from "./db";

const { codeRequest } = schema;
const HOUR = 3_600_000;

/** Counts tries without keeping whose they were. */
const mark = (kind: string, value: string) => createHmac("sha256", process.env.BETTER_AUTH_SECRET ?? "local").update(`${kind}:${value}`).digest("hex");

export async function noteTry(kind: string, value: string) {
  const db = await getDb();
  await db.delete(codeRequest).where(lt(codeRequest.at, new Date(Date.now() - 24 * HOUR)));
  await db.insert(codeRequest).values({ key: mark(kind, value) });
}

/** How many tries were noted in the last hour. */
export async function triesOf(kind: string, value: string): Promise<number> {
  const [{ n }] = await (await getDb()).select({ n: count() }).from(codeRequest)
    .where(and(eq(codeRequest.key, mark(kind, value)), gt(codeRequest.at, new Date(Date.now() - HOUR))));
  return n;
}
