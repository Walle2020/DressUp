import "server-only";

export const googleConfigured = Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);

/** What a Vercel deployment still needs before it can start. Local development needs nothing. */
export function missingSetup(): string[] {
  if (!process.env.VERCEL) return [];
  return ["DATABASE_URL", "BETTER_AUTH_SECRET"].filter((name) => !process.env[name]);
}

const aiConfigured = Boolean(process.env.ANTHROPIC_API_KEY || process.env.AI_GATEWAY_API_KEY || process.env.VERCEL);

/**
 * AI calls cost the deployment's owner money. On a public deployment they are limited to
 * the addresses in AI_ALLOWED_EMAILS, and are off until that is set.
 */
export function canUseAi(user: { email: string; emailVerified: boolean; isAnonymous?: boolean | null }): boolean {
  if (!aiConfigured) return false;
  if (!process.env.VERCEL) return true;
  const allowed = (process.env.AI_ALLOWED_EMAILS ?? "").toLowerCase().split(",").map((e) => e.trim()).filter(Boolean);
  return !user.isAnonymous && user.emailVerified && allowed.includes(user.email.toLowerCase());
}
