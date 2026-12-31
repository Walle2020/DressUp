import "server-only";

/** Pasted keys often bring a space or quotation marks with them. */
export const pasted = (value: string | undefined) => (value ?? "").trim().replace(/^(["'])(.*)\1$/, "$2");

export const googleClient = { clientId: pasted(process.env.GOOGLE_CLIENT_ID), clientSecret: pasted(process.env.GOOGLE_CLIENT_SECRET) };

/** Names of the settings Google sign-in still needs. Without both, every Google and Gmail button is hidden. */
export const missingGoogle = ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"].filter((name) => !pasted(process.env[name]));
export const googleConfigured = !missingGoogle.length;

/** Signs in people with Hotmail, Outlook.com and Live addresses, and reads their order emails. Hidden without both. */
export const microsoftClient = { clientId: pasted(process.env.MICROSOFT_CLIENT_ID), clientSecret: pasted(process.env.MICROSOFT_CLIENT_SECRET) };
export const microsoftConfigured = Boolean(microsoftClient.clientId && microsoftClient.clientSecret);

/** Sends sign-in codes. Without both settings, signing in by email is not offered. */
const [key, from] = [pasted(process.env.RESEND_API_KEY), pasted(process.env.EMAIL_FROM)];
export const mailer = { key, from, ready: Boolean(key && from) };

/** What a Vercel deployment still needs before it can start. Local development needs nothing. */
export function missingSetup(): string[] {
  if (!process.env.VERCEL) return [];
  return ["DATABASE_URL", "BETTER_AUTH_SECRET"].filter((name) => !process.env[name]);
}

const aiConfigured = Boolean(process.env.ANTHROPIC_API_KEY || process.env.AI_GATEWAY_API_KEY || process.env.VERCEL);

/** AI calls cost the deployment's owner money, so on a public deployment they need a proven email address, not a guest account. */
export function canUseAi(user: { emailVerified: boolean; isAnonymous?: boolean | null }): boolean {
  if (!aiConfigured) return false;
  if (!process.env.VERCEL) return true;
  return !user.isAnonymous && user.emailVerified;
}

/** Whether pictures of clothes can be made: they only come through Vercel AI Gateway. */
export const canPicture = (user: Parameters<typeof canUseAi>[0]) => Boolean(process.env.VERCEL || process.env.AI_GATEWAY_API_KEY) && canUseAi(user);

/** Realistic pictures of outfits are paid for one by one, so they stay off unless asked for. The drawings are free. */
export const picturesOn = () => process.env.REALISTIC_PICTURES === "true";
