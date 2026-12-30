import { getAuth } from "@/lib/auth";
import { ICloudSignInError, ownsMailbox } from "@/lib/icloud";
import { noteTry, triesOf } from "@/lib/limit";
import { appPassword, isAppleMail } from "@/lib/orders";

const reply = (body: { error?: string }, status = 200) => Response.json(body, { status });
/** Wrong passwords in an hour, for one address and for one network. */
const WRONG = { address: 6, network: 15 };

/**
 * Signs someone in because Apple let them into the mailbox, which proves the address is theirs.
 * Only for Apple's own addresses, where the name signed in with is the address itself. The password is not kept.
 */
export async function POST(request: Request) {
  // Another site cannot send this type without asking first, so it cannot sign anyone in behind their back.
  if (!request.headers.get("content-type")?.startsWith("application/json")) return reply({ error: "That could not be read." }, 415);
  const body = (await request.json().catch(() => ({}))) as { email?: unknown; password?: unknown };
  const email = String(body?.email ?? "").trim().toLowerCase();
  const password = appPassword(String(body?.password ?? ""));
  if (email.length > 254 || !/^[a-z0-9._+-]+@[a-z.]+$/.test(email) || !isAppleMail(email)) return reply({ error: "Enter an address that ends in icloud.com, me.com or mac.com." }, 400);
  if (!password) return reply({ error: "That isn't an app-specific password. It has 16 lower-case letters, like abcd-efgh-ijkl-mnop." }, 400);
  const ip = request.headers.get("x-real-ip") ?? request.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "unknown";
  if ((await triesOf("icloud", email)) >= WRONG.address || (await triesOf("icloud-ip", ip)) >= WRONG.network) return reply({ error: "Too many wrong passwords. Try again in an hour." }, 429);

  try {
    await ownsMailbox(email, password);
  } catch (error) {
    if (error instanceof ICloudSignInError) {
      await noteTry("icloud", email);
      await noteTry("icloud-ip", ip);
      return reply({ error: "Apple didn't accept that. Check the address, and that the password is a new app-specific one." }, 403);
    }
    console.error("iCloud sign-in failed", (error as { code?: string }).code ?? (error instanceof Error ? error.name : ""));
    return reply({ error: "iCloud Mail is not responding. Try again in a few minutes." }, 502);
  }
  // Apple has done what an emailed code would do, so the code is made and used up here.
  const { api } = await getAuth();
  const otp = await api.createVerificationOTP({ body: { email, type: "sign-in" } });
  const signedIn = await api.signInEmailOTP({ body: { email, otp }, headers: request.headers, asResponse: true });
  if (!signedIn.ok) return reply({ error: "Signing in did not work. Try again." }, 500);
  const response = reply({});
  for (const cookie of signedIn.headers.getSetCookie()) response.headers.append("set-cookie", cookie);
  return response;
}
