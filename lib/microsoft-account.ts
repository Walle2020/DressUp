/** What DressUp asks Microsoft for: who someone is, and to read their mail. */
export const MICROSOFT_SCOPES = ["openid", "profile", "email", "offline_access", "Mail.Read"];

/** Microsoft writes permissions in short or in full, and not always in the same case. */
export const readsMail = (granted: string | null | undefined) => Boolean(granted?.split(/[\s,]+/).some((s) => /(^|\/)mail\.read$/i.test(s)));

/** Every personal account carries this, and no work or school account does. */
const PERSONAL = "9188040d-6c67-4c5b-b112-36a304b66dad";
const MAILBOX = /^[^\s@]+@(?:(?:hotmail|outlook|live)\.(?:com|[a-z]{2}|(?:com?)\.[a-z]{2})|msn\.com|windowslive\.com|passport\.com)$/;

/**
 * Who a Microsoft sign-in belongs to. A Microsoft account can be made with any address, a Gmail one included,
 * so only addresses that Microsoft itself hands out prove anything. Those are also the ones with a mailbox to read.
 */
export function microsoftPerson(idToken: string | undefined) {
  let claims: Record<string, unknown>;
  try {
    claims = JSON.parse(Buffer.from(idToken!.split(".")[1], "base64url").toString("utf8"));
  } catch {
    return null;
  }
  const { oid, tid } = claims;
  const email = String(claims.email ?? claims.preferred_username ?? "").trim().toLowerCase();
  if (typeof oid !== "string" || !oid.trim() || tid !== PERSONAL || !MAILBOX.test(email)) return null;
  return { user: { name: String(claims.name || email.split("@")[0]), email, emailVerified: true }, data: { ...claims, oid } };
}
