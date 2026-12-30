import "server-only";
import { getAuth } from "./auth";
import { mailer } from "./env";
import { noteTry, triesOf } from "./limit";

/** Codes in an hour, so that nobody can flood an inbox or use up the day's emails. */
const HOURLY = { email: 5, ip: 15 };

/** Written down first and counted after, so requests side by side cannot slip through. */
async function tooMany(email: string, ip: string): Promise<boolean> {
  await noteTry("email", email);
  await noteTry("ip", ip);
  return (await triesOf("email", email)) > HOURLY.email || (await triesOf("ip", ip)) > HOURLY.ip;
}

/** Emails a sign-in code. Returns what to tell the person if it was not sent. */
export async function emailCode(address: string, ip: string): Promise<string | null> {
  const email = address.trim().toLowerCase();
  if (!mailer.ready) return "Signing in by email is not set up on this site.";
  if (email.length > 254 || !/^[^\s@<>",;]+@[^\s@<>",;]+\.[^\s@<>",;]+$/.test(email)) return "That doesn't look like an email address.";
  if (await tooMany(email, ip)) return "That's a lot of codes. Try again in an hour.";
  const code = await (await getAuth()).api.createVerificationOTP({ body: { email, type: "sign-in" } });
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { authorization: `Bearer ${mailer.key}`, "content-type": "application/json", "user-agent": "dressup" },
      body: JSON.stringify({
        from: mailer.from, to: [email], subject: `${code} is your DressUp code`,
        text: `Your DressUp code is ${code}\n\nIt works for 10 minutes. If you didn't ask for it, ignore this email.`,
      }),
      signal: AbortSignal.timeout(10_000),
      cache: "no-store",
    });
    if (res.ok) return null;
    // Resend's answer can name the address, so only its error code is logged.
    const { name } = (await res.json().catch(() => ({}))) as { name?: string };
    console.error("Sign-in code not sent", res.status, name);
    if (res.status === 401 || res.status === 403 || res.status === 422) return "DressUp can't send email to that address yet. Its owner needs to check the email settings.";
  } catch (error) {
    console.error("Sign-in code not sent", error instanceof Error ? error.name : "");
  }
  return "The code could not be sent. Try again in a minute.";
}
