import "server-only";
import { pasted } from "./env";

// Composio holds each person's Google permission and adds it to requests sent through its proxy.
// This app never sees the Google token. https://docs.composio.dev/docs/authentication/managed-auth-for-custom-tools
const API = "https://backend.composio.dev/api/v3.1";

/** Composio's names for the Google services DressUp reads. */
export type GoogleApp = "gmail" | "googlecalendar";
export const isGoogleApp = (v: unknown): v is GoogleApp => v === "gmail" || v === "googlecalendar";

const apiKey = () => pasted(process.env.COMPOSIO_API_KEY);
/** Off unless asked for: Composio always needs an approval of its own, after signing in. */
export const composioConfigured = () => process.env.USE_COMPOSIO === "true" && Boolean(apiKey());

/** Optional: a config that asks for narrower permissions than Composio's defaults. */
const authConfig = (app: GoogleApp) =>
  app === "gmail" ? process.env.COMPOSIO_GMAIL_AUTH_CONFIG_ID : process.env.COMPOSIO_CALENDAR_AUTH_CONFIG_ID;

export class ComposioError extends Error {
  constructor(readonly status: number, what: string) {
    super(`Composio returned ${status} for ${what}`);
  }
}

/** Composio refused the site's own key. Trying again will not help: its owner has to replace it. */
export class ComposioKeyError extends ComposioError {
  constructor() {
    super(401, "COMPOSIO_API_KEY");
    this.message = apiKey().startsWith("ak_")
      ? "Composio refused COMPOSIO_API_KEY. Create a new project key, save it, and redeploy."
      : "COMPOSIO_API_KEY is not a project key. Project keys start with ak_. Create one in the Composio dashboard, save it, and redeploy.";
  }
}

/** Composio says how long to wait when it is called too fast. Longer waits are left for the next check. */
const MAX_WAIT_S = 15;

async function call<T>(method: string, path: string, body?: object, retries = 2): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: { "x-api-key": apiKey(), ...(body && { "content-type": "application/json" }) },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(25_000),
    cache: "no-store",
  });
  if (res.status === 429 && retries > 0) {
    const wait = Number(res.headers.get("retry-after") ?? 2);
    if (wait <= MAX_WAIT_S) {
      // Spread out, since a page of emails is read side by side.
      await new Promise((r) => setTimeout(r, wait * 1000 + Math.random() * 500));
      return call(method, path, body, retries - 1);
    }
  }
  if (res.status === 401) throw new ComposioKeyError();
  if (!res.ok) throw new ComposioError(res.status, `${method} ${path.split("/")[1]}`);
  return (await res.json().catch(() => null)) as T;
}

/** Starts a connection. The person approves it at `url`, then comes back to `callback`. */
export async function startLink(userId: string, app: GoogleApp, callback: string) {
  const config = authConfig(app);
  const session = await call<{ session_id: string }>("POST", "/tool_router/session", {
    user_id: userId,
    toolkits: { enable: [app] },
    ...(config && { auth_configs: { [app]: config } }),
  });
  const link = await call<{ redirect_url: string; connected_account_id: string }>(
    "POST", `/tool_router/session/${encodeURIComponent(session.session_id)}/link`, { toolkit: app, callback_url: callback },
  );
  return { url: link.redirect_url, accountId: link.connected_account_id };
}

export async function accountActive(accountId: string): Promise<boolean> {
  try {
    return (await call<{ status: string }>("GET", `/connected_accounts/${encodeURIComponent(accountId)}`)).status === "ACTIVE";
  } catch (error) {
    if (error instanceof ComposioError && error.status === 404) return false;
    throw error;
  }
}

/** Sends a read to Google as the account's owner. `status` is Google's own answer. */
export function proxyGet(userId: string, accountId: string, url: string, params: [string, string][] = []) {
  return call<{ status: number; data: unknown }>("POST", "/tools/execute/proxy", {
    user_id: userId,
    connected_account_id: accountId,
    endpoint: url,
    method: "GET",
    parameters: params.map(([name, value]) => ({ name, value, type: "query" })),
  });
}

/**
 * Removes the account from Composio, which ends DressUp's access. The permission is not revoked at Google:
 * that can cover the person's other Composio connections too, such as Calendar when only Gmail is disconnected.
 */
export async function dropAccount(accountId: string) {
  try {
    await call("DELETE", `/connected_accounts/${encodeURIComponent(accountId)}`);
  } catch (error) {
    if (!(error instanceof ComposioError && error.status === 404)) throw error;
  }
}
