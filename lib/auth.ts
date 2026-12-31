import "server-only";
import { randomBytes } from "node:crypto";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { anonymous } from "better-auth/plugins/anonymous";
import { emailOTP } from "better-auth/plugins/email-otp";
import { and, eq, ne } from "drizzle-orm";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { getDb, schema } from "./db";
import { composioConfigured } from "./composio";
import { MICROSOFT_SCOPES, microsoftPerson } from "./microsoft-account";
import { googleClient, googleConfigured, mailer, microsoftClient, microsoftConfigured, missingSetup } from "./env";

/** What was allowed this time. */
const granted = (tokens: { scopes?: string[] }) => ({ granted: tokens.scopes?.join(" ") });

async function create() {
  const db = await getDb();
  return betterAuth({
    database: drizzleAdapter(db, { provider: "pg", schema }),
    // In development a new secret per process is fine: it only signs you out on restart.
    secret: process.env.BETTER_AUTH_SECRET ?? (process.env.VERCEL ? undefined : randomBytes(32).toString("hex")),
    socialProviders: {
      ...(googleConfigured && {
        google: {
          ...googleClient,
          getAccountFields: granted,
          // With Composio, Google sign-in only says who someone is.
          ...(composioConfigured()
            ? { prompt: "select_account" as const }
            : { accessType: "offline" as const, prompt: "select_account consent" as const }),
        },
      }),
      ...(microsoftConfigured && {
        microsoft: {
          ...microsoftClient,
          // Personal accounts only: a work account's address is whatever its administrator typed.
          tenantId: "consumers",
          prompt: "select_account" as const,
          disableDefaultScope: true, scope: MICROSOFT_SCOPES,
          getUserInfo: async (tokens: { idToken?: string }) => microsoftPerson(tokens.idToken) as never,
          getAccountFields: granted,
        },
      }),
    },
    // Long enough to open DressUp now and then: signing in again can mean making another Apple password.
    session: { expiresIn: 90 * 86400 },
    // The landing page says what went wrong.
    onAPIError: { errorURL: "/welcome" },
    // Google tokens can read mail, so they are never stored in plain text.
    account: {
      encryptOAuthTokens: true, additionalFields: { granted: { type: "string", required: false } },
      // Someone who signed in with an iCloud address may still have their orders in Gmail.
      accountLinking: { allowDifferentEmails: true },
    },
    databaseHooks: {
      account: {
        create: {
          // One account of each kind, so there is never a doubt about whose mail is read.
          before: async (account) => {
            if (!["google", "microsoft"].includes(account.providerId)) return;
            const [other] = await db.select({ id: schema.account.id }).from(schema.account)
              .where(and(eq(schema.account.userId, account.userId), eq(schema.account.providerId, account.providerId)));
            if (other) return false;
          },
          // A second mailbox has its own three years to read. Emails already read are skipped.
          after: async (account) => {
            await db.update(schema.profile).set({ mailCheckedAt: null, mailThrough: null }).where(eq(schema.profile.userId, account.userId));
          },
        },
      },
    },
    // Codes are sent by lib/sign-in-code.ts, which limits them. The plugin's other uses are not needed.
    disabledPaths: ["send-verification-otp", "check-verification-otp", "verify-email", "request-password-reset", "reset-password", "request-email-change", "change-email"]
      .map((path) => `/email-otp/${path}`).concat("/forget-password/email-otp", ...(mailer.ready ? [] : ["/sign-in/email-otp"])),
    plugins: [
      anonymous({
        // Someone who tried the sample first keeps what they added themselves.
        onLinkAccount: async ({ anonymousUser, newUser }) => {
          await db
            .update(schema.garment)
            .set({ userId: newUser.user.id })
            .where(and(eq(schema.garment.userId, anonymousUser.user.id), ne(schema.garment.source, "sample")));
        },
      }),
      emailOTP({
        expiresIn: 600, storeOTP: "hashed", rateLimit: { window: 60, max: 6 },
        sendVerificationOTP: async () => { throw new Error("Codes are sent by lib/sign-in-code.ts"); },
      }),
      nextCookies(),
    ],
  });
}

type Auth = Awaited<ReturnType<typeof create>>;
const store = globalThis as unknown as { dressupAuth?: Promise<Auth> };
export const getAuth = () => (store.dressupAuth ??= create());

export const currentUser = cache(async () => {
  if (missingSetup().length) return null;
  const session = await (await getAuth()).api.getSession({ headers: await headers() });
  return session?.user ?? null;
});

export async function requireUser() {
  const user = await currentUser();
  if (!user) redirect("/welcome");
  return user;
}
