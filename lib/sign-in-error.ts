import "server-only";
import { googleClient, microsoftClient } from "./env";

type From = "Google" | "Microsoft";

/** The answer is "invalid_client" when the ID and secret do not belong together, and complains about the code otherwise. */
async function secretRefused(from: From): Promise<boolean> {
  const client = from === "Google" ? googleClient : microsoftClient;
  try {
    const res = await fetch(from === "Google" ? "https://oauth2.googleapis.com/token" : "https://login.microsoftonline.com/consumers/oauth2/v2.0/token", {
      method: "POST",
      body: new URLSearchParams({
        grant_type: "authorization_code", code: "check", redirect_uri: "https://localhost",
        client_id: client.clientId, client_secret: client.clientSecret,
      }),
      signal: AbortSignal.timeout(5000),
      cache: "no-store",
    });
    return ((await res.json()) as { error?: string }).error === "invalid_client";
  } catch {
    return false;
  }
}

/** What to tell someone who was sent back without a working sign-in. */
export async function signInError(code: unknown, from: From = "Google"): Promise<string | null> {
  if (typeof code !== "string" || !/^\w{1,60}$/.test(code)) return null;
  if (code === "access_denied") {
    return from === "Microsoft" ? "Microsoft did not give permission, so you are not signed in. Try again, and accept on Microsoft's page."
      : "Google did not give permission, so you are not signed in. Try again, and choose Continue on Google's page. If Google says access is blocked, DressUp's owner needs to add your address to its testers first.";
  }
  if (from === "Microsoft" && code === "unable_to_get_user_info") return "That Microsoft account doesn't use a Hotmail, Outlook.com, Live or MSN address. If you shop with Gmail or iCloud, choose that instead.";
  if (code.startsWith("state_") || code === "please_restart_the_process") return "That sign-in expired or began on another address. Try again from here.";
  if (code === "invalid_code") {
    return (await secretRefused(from))
      ? `${from} does not accept this site's client secret. Its owner needs to replace ${from.toUpperCase()}_CLIENT_SECRET in the Vercel project settings, then redeploy.`
      : `${from}'s sign-in code had expired. Try again.`;
  }
  return `${from} sign-in did not finish (${code}). Try again.`;
}
