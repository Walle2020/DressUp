import "server-only";
import { and, eq } from "drizzle-orm";
import { headers } from "next/headers";
import { getAuth } from "./auth";
import { getDb, schema } from "./db";

type Provider = "google" | "microsoft";
const { account } = schema;

/** A valid access token for the signed-in person. Better Auth refreshes it when it has expired. */
export async function accessToken(provider: Provider): Promise<string | null> {
  try {
    const { api } = await getAuth();
    const linked = (await api.listUserAccounts({ headers: await headers() })).find((a) => a.providerId === provider);
    if (linked) return (await api.getAccessToken({ body: { accountId: linked.id }, headers: await headers() })).accessToken || null;
  } catch (error) {
    console.error(`No ${provider} token`, error instanceof Error ? error.message : error);
  }
  return null;
}

/** What someone allowed when they last signed in or connected. Undefined if they never have. */
export async function permissions(userId: string, provider: Provider): Promise<string | null | undefined> {
  const [row] = await (await getDb()).select({ granted: account.granted }).from(account).where(and(eq(account.userId, userId), eq(account.providerId, provider)));
  return row && row.granted;
}
