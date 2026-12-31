import { eq } from "drizzle-orm";
import { currentUser } from "@/lib/auth";
import { getProfile } from "@/lib/data";
import { getDb, schema } from "@/lib/db";
import { canUseAi } from "@/lib/env";
import { readMail } from "@/lib/importer";
import { mailboxes } from "@/lib/mailboxes";
import type { ImportResult } from "@/lib/mail";

const reply = (body: ImportResult, status = 200) => Response.json(body, { status });

/**
 * Reads one page of order emails. The browser calls this repeatedly, so it can show progress and be stopped.
 * It is not a server action because those run one at a time, and a long check would hold up everything else.
 */
export async function POST(request: Request) {
  const user = await currentUser();
  if (!user) return reply({ error: "You are signed out. Sign in to check your email." }, 401);
  if (!canUseAi(user)) return reply({ error: "Sign in to read receipts." }, 403);
  const { next, failed, stop } = (await request.json().catch(() => ({}))) as { next?: unknown; failed?: unknown; stop?: unknown };

  const note = async (values: { mailCheckedAt: Date; mailThrough?: Date }) =>
    (await getDb()).update(schema.profile).set(values).where(eq(schema.profile.userId, user.id));
  const { mailThrough } = await getProfile(user.id);
  if (stop === true) {
    await note({ mailCheckedAt: new Date() });
    return reply({ found: 0, returned: 0, checked: 0, failed: 0 });
  }

  const result = await readMail(user.id, await mailboxes(user.id), mailThrough, typeof next === "string" ? next : undefined);
  if ("error" in result) {
    // Reconnecting should start a check straight away. Any other fault waits its turn.
    if (!result.reconnect) await note({ mailCheckedAt: new Date() });
  } else if (!result.next) {
    // If anything could not be read, the next check covers the same ground. Emails already read are skipped.
    const complete = result.failed === 0 && !failed;
    await note({ mailCheckedAt: new Date(), ...(complete && { mailThrough: new Date() }) });
  }
  return reply(result);
}
