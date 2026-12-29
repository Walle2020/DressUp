import "server-only";

export const googleConfigured = Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);

/** What a Vercel deployment still needs before it can start. Local development needs nothing. */
export function missingSetup(): string[] {
  if (!process.env.VERCEL) return [];
  return ["DATABASE_URL", "BETTER_AUTH_SECRET"].filter((name) => !process.env[name]);
}

const aiConfigured = Boolean(process.env.ANTHROPIC_API_KEY || process.env.AI_GATEWAY_API_KEY || process.env.VERCEL);

/** AI calls cost the deployment's owner money, so on a public deployment they need a Google sign-in, not a guest account. */
export function canUseAi(user: { emailVerified: boolean; isAnonymous?: boolean | null }): boolean {
  if (!aiConfigured) return false;
  if (!process.env.VERCEL) return true;
  return !user.isAnonymous && user.emailVerified;
}
