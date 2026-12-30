import { currentUser } from "@/lib/auth";
import { canUseAi } from "@/lib/env";
import { canReachICloud, findOrders, ICloudSignInError, readOrders } from "@/lib/icloud";
import { readICloud, unread } from "@/lib/importer";
import { noteTry, triesOf } from "@/lib/limit";
import type { ImportResult } from "@/lib/mail";
import { appPassword, isMailRef, MAIL_BATCH, type MailRef } from "@/lib/orders";

type Reply = ImportResult | { emails: MailRef[] };
const reply = (body: Reply, status = 200) => Response.json(body, { status });

/** For checking a deployment: some hosts block mail connections. */
export const GET = async () => Response.json({ reachable: await canReachICloud() });

/** Wrong passwords in an hour, so this cannot be used to guess someone else's. Apple would also lock them out. */
const WRONG = 6;

/**
 * Scans iCloud Mail once. The first call lists the order emails, and the browser then sends them back a few at a time.
 * The password comes with each call, is used for that call only, and is never saved.
 */
export async function POST(request: Request) {
  const user = await currentUser();
  if (!user) return reply({ error: "You are signed out. Sign in to scan your email." }, 401);
  if (!canUseAi(user)) return reply({ error: "Sign in to read receipts." }, 403);
  const body = (await request.json().catch(() => ({}))) as { email?: unknown; password?: unknown; emails?: unknown };
  const email = String(body.email ?? "").trim();
  const password = appPassword(String(body.password ?? ""));
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return reply({ error: "Enter your full iCloud email address." }, 400);
  if (!password) return reply({ error: "That isn't an app-specific password. It has 16 lower-case letters, like abcd-efgh-ijkl-mnop." }, 400);
  if ((await triesOf("icloud", user.id)) >= WRONG) return reply({ error: "Too many wrong passwords. Try again in an hour." }, 429);

  try {
    if (body.emails === undefined) {
      const found = await findOrders(email, password);
      const fresh = new Set(await unread(user.id, found.map((f) => f.key)));
      return reply({ emails: found.filter((f) => fresh.has(f.key)) });
    }
    if (!Array.isArray(body.emails) || body.emails.length > MAIL_BATCH || !body.emails.every(isMailRef)) return reply({ error: "That could not be read." }, 400);
    // A repeat of a request that was cut off has nothing left to do.
    const fresh = new Set(await unread(user.id, body.emails.map((e) => e.key)));
    const todo = body.emails.filter((e) => fresh.has(e.key));
    const result = todo.length ? await readICloud(user.id, await readOrders(email, password, todo)) : { found: 0, returned: 0, failed: 0, checked: 0 };
    return reply("error" in result ? result : { ...result, checked: body.emails.length }, "error" in result ? 503 : 200);
  } catch (error) {
    if (error instanceof ICloudSignInError) {
      await noteTry("icloud", user.id);
      return reply({ error: "Apple didn't accept that. Check the address, and that the password is a new app-specific one." }, 403);
    }
    // Only the kind of fault: the message could repeat what was sent.
    console.error("iCloud scan failed", (error as { code?: string }).code ?? (error instanceof Error ? error.name : ""));
    return reply({ error: "iCloud Mail is not responding. Try again in a few minutes." }, 502);
  }
}
