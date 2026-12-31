"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useId, useRef, useState, useTransition } from "react";
import { loadSample, sendCode } from "@/app/actions";
import { GoogleButton, MicrosoftButton } from "@/components/client";
import { authClient } from "@/lib/auth-client";

/** The email someone shops with decides how they come in: each of these signs them in and finds their orders. */
export function SignInWays({ google, microsoft, composio, email, ask, back }: { google: boolean; microsoft: boolean; composio: boolean; email: boolean; ask: string; back?: () => void }) {
  const [other, setOther] = useState(false);
  const label = useId();
  const opened = Boolean(back);
  const arrive = useCallback((el: HTMLDivElement | null) => { if (opened) el?.focus({ preventScroll: true }); }, [opened]);
  if (other) return <EmailCode back={() => setOther(false)} />;
  return (
    // Opened by a button that is now gone, so the question takes over from it.
    <div className="choices" role="group" aria-labelledby={label} tabIndex={-1} ref={arrive}>
      <p id={label}>{ask}</p>
      <div className="row">
        {google && <GoogleButton mode="sign-in" composio={composio}>Gmail</GoogleButton>}
        <Link className="button" href="/icloud">iCloud Mail</Link>
        {microsoft && <MicrosoftButton mode="sign-in">Hotmail or Outlook</MicrosoftButton>}
        {email && <button type="button" className="button" onClick={() => setOther(true)}>Another email</button>}
        {back && <button type="button" className="link" onClick={back}>Back</button>}
      </div>
    </div>
  );
}

/** The landing page's ways in: their own wardrobe first, the example second. Which email comes after that. */
export function SignIn({ google, microsoft, composio, email, guest, example }: { google: boolean; microsoft: boolean; composio: boolean; email: boolean; guest: boolean; example: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  const trySample = () => start(async () => {
    // Someone who has seen the example already has a guest account.
    const { error } = guest ? { error: null } : await authClient.signIn.anonymous();
    if (error) {
      return setError(error.status === 429 ? "Too many tries at once. Wait ten seconds, then try again." : "The example could not start. Reload the page and try again.");
    }
    await loadSample();
    router.push("/today");
  });
  return (
    <div>
      {open ? <SignInWays google={google} microsoft={microsoft} composio={composio} email={email} ask="Where do your order emails go?" back={() => setOpen(false)} /> : (
        <div className="row">
          <button type="button" className="button" onClick={() => setOpen(true)}>Build my wardrobe</button>
          {example && <button type="button" className="link" onClick={trySample} disabled={pending} aria-busy={pending}>See an example</button>}
        </div>
      )}
      {error && <p className="error" role="alert">{error}</p>}
      <p className="small">From your emails, DressUp only reads clothes you ordered or returned. <Link href="/privacy">Privacy</Link></p>
    </div>
  );
}

function EmailCode({ back }: { back: () => void }) {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const code = useRef<HTMLInputElement>(null);

  const send = () => start(async () => {
    const problem = await sendCode(email).catch(() => "The code could not be sent. Try again in a minute.");
    setError(problem);
    if (!problem) setSent(true);
  });
  const enter = (otp: string) => start(async () => {
    const { error } = await authClient.signIn.emailOtp({ email: email.trim(), otp });
    if (!error) {
      // Today sends anyone without clothes to build their wardrobe. Other pages carry on where they were.
      if (window.location.pathname === "/welcome") window.location.assign("/today");
      else window.location.reload();
      return;
    }
    setError(error.status === 429 ? "Too many tries at once. Wait a minute, then try again."
      : error.code === "OTP_EXPIRED" || error.code === "TOO_MANY_ATTEMPTS" ? "That code no longer works. Send a new one."
      : error.status >= 500 || !error.status ? "That did not go through. Try again." : "That code isn't right. Check the latest email.");
    if (code.current) { code.current.value = ""; code.current.focus(); }
  });

  return (
    <form className="code" aria-busy={pending} onSubmit={(e) => {
      e.preventDefault();
      if (!sent) send();
      else if (code.current) enter(code.current.value.replace(/\D/g, ""));
    }}>
      {sent ? (
        <label className="field">Enter the code sent to {email.trim()}
          <input
            key="code" ref={code} autoFocus required inputMode="numeric" autoComplete="one-time-code" pattern="\s*(\d\s*){6}" title="The six digits from the email" readOnly={pending}
            onChange={(e) => { const digits = e.target.value.replace(/\D/g, ""); if (digits.length === 6 && !pending) enter(digits); }}
          />
        </label>
      ) : (
        <label className="field">Your email
          <input key="email" type="email" autoFocus required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
      )}
      <div className="row">
        <button className="button" disabled={pending}>{sent ? "Continue" : "Email me a code"}</button>
        {sent && <button type="button" className="link" disabled={pending} onClick={send}>Send again</button>}
        <button type="button" className="link" disabled={pending} onClick={() => { setError(null); if (sent) setSent(false); else back(); }}>Back</button>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
    </form>
  );
}
