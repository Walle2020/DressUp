import "server-only";
import { googleConfigured, microsoftConfigured } from "./env";
import { googleConnected } from "./google";
import type { MailApp } from "./mail";
import { readsMail } from "./microsoft-account";
import { permissions } from "./tokens";

/** Mailboxes DressUp can keep reading for the signed-in person. Outlook comes first, since its permission lasts longer than Gmail's does in testing. */
export async function mailboxes(userId: string): Promise<MailApp[]> {
  const [outlook, gmail] = await Promise.all([
    microsoftConfigured && permissions(userId, "microsoft").then(readsMail),
    googleConfigured && googleConnected("gmail"),
  ]);
  return [...(outlook ? ["outlook" as const] : []), ...(gmail ? ["gmail" as const] : [])];
}
