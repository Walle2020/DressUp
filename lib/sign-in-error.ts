import "server-only";
import { googleClient } from "./env";

/** Google answers "invalid_client" when the ID and secret do not belong together, and complains about the code otherwise. */
async function secretRefused(): Promise<boolean> {
  try {
    const res = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      body: new URLSearchParams({
        grant_type: "authorization_code", code: "check", redirect_uri: "https://localhost",
        client_id: googleClient.clientId, client_secret: googleClient.clientSecret,
      }),
      signal: AbortSignal.timeout(5000),
      cache: "no-store",
    });
    return ((await res.json()) as { error?: string }).error === "invalid_client";
  } catch {
    return false;
  }
}

/** What to tell someone whom Google sent back without a working sign-in. */
export async function signInError(code: unknown): Promise<string | null> {
  if (typeof code !== "string" || !/^\w{1,60}$/.test(code)) return null;
  if (code === "access_denied") return "Google did not give permission, so you are not signed in. Try again, and choose Continue on Google's page. If Google says access is blocked, DressUp's owner needs to add your address to its testers first.";
  if (code.startsWith("state_") || code === "please_restart_the_process") return "That sign-in expired or began on another address. Try again from here.";
  if (code === "invalid_code") {
    return (await secretRefused())
      ? "Google does not accept this site's client secret. Its owner needs to replace GOOGLE_CLIENT_SECRET in the Vercel project settings, then redeploy."
      : "Google's sign-in code had expired. Try again.";
  }
  return `Google sign-in did not finish (${code}). Try again.`;
}
