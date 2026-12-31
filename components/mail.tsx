"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, useTransition, type ReactNode } from "react";
import { GoogleButton, MicrosoftButton } from "@/components/client";
import { HueAtWork, Working } from "@/components/working";
import { inFront } from "@/lib/in-front";
import type { ImportResult, MailApp } from "@/lib/mail";
import { appPassword, isAppleMail, MAIL_BATCH, type MailRef } from "@/lib/orders";

const CHECK_NOW = "dressup:check-mail";
const STOP = "dressup:stop-mail";
const LOCK = "dressup-mail";
const halt = () => window.dispatchEvent(new Event(STOP));
/** Stops a very full mailbox from running for hours. The next check carries on from there. */
const MAX_PAGES = 50;

type Totals = { checked: number; found: number; returned: number; failed: number };

const ask = async (body: object): Promise<ImportResult> => {
  const res = await fetch("/api/mail", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  return res.json();
};
const items = (n: number) => `${n} ${n === 1 ? "item" : "items"}`;

type Outcome = { asked: boolean; icloud?: boolean; stopped?: boolean; error?: string; reconnect?: MailApp } & Totals;
type State = { progress?: Totals & { icloud?: boolean; of?: number }; result?: Outcome };

/** Shared by the bar in the layout and the page for building a wardrobe. */
let state: State = {};
const IDLE: State = {};
const listeners = new Set<() => void>();
const update = (next: State) => { state = next; listeners.forEach((l) => l()); };
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
const useMail = () => useSyncExternalStore(subscribe, () => state, () => IDLE);

/** Reads every order email in iCloud Mail, once. The password stays in this function and goes when it ends. */
async function scanICloud(email: string, password: string, refresh: () => void): Promise<void> {
  const t: Totals = { checked: 0, found: 0, returned: 0, failed: 0 };
  let stopped = false;
  const stop = () => { stopped = true; };
  const send = async (emails?: MailRef[]): Promise<ImportResult | { emails: MailRef[] }> => {
    for (let tries = 0; ; tries++) {
      await inFront();
      let away = false;
      const look = () => { away ||= document.hidden; };
      document.addEventListener("visibilitychange", look);
      const res = await fetch("/api/icloud", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password, emails }) }).catch(() => null);
      document.removeEventListener("visibilitychange", look);
      const body = await res?.json().catch(() => null);
      if (body && res!.status < 500) return body;
      // Cut off by switching apps says nothing about the service, so that does not count as a try.
      if (!res && away) { tries--; continue; }
      if (tries >= 1) return body ?? { error: "The connection dropped. Anything already found is saved." };
      await new Promise((done) => setTimeout(done, 2000));
    }
  };
  const work = async () => {
    window.addEventListener(STOP, stop);
    update({ progress: { ...t, icloud: true } });
    let error: string | undefined;
    const list = await send();
    if ("error" in list) error = list.error;
    else if ("emails" in list) {
      const of = list.emails.length;
      for (let i = 0; i < of && !stopped; i += MAIL_BATCH) {
        update({ progress: { ...t, icloud: true, of } });
        const page = await send(list.emails.slice(i, i + MAIL_BATCH));
        if ("error" in page) { error = page.error; break; }
        if ("emails" in page) break;
        for (const k of ["checked", "found", "returned", "failed"] as const) t[k] += page[k];
        if (page.found && window.location.pathname === "/wardrobe/add") refresh();
      }
    }
    window.removeEventListener(STOP, stop);
    update({ result: { ...t, error, asked: true, icloud: true, stopped } });
    refresh();
  };
  const busy = () => update({ result: { ...t, asked: true, icloud: true, error: "Your other emails are still being read. Try again when that has finished." } });
  if (navigator.locks) await navigator.locks.request(LOCK, { ifAvailable: true }, async (lock) => { if (lock) await work(); else busy(); });
  else await work();
}

const Reconnect = ({ app, composio }: { app: MailApp; composio: boolean }) => app === "outlook"
  ? <MicrosoftButton mode="connect">Connect Hotmail or Outlook</MicrosoftButton>
  : <GoogleButton mode="connect" composio={composio}>Connect Gmail</GoogleButton>;

/** Lives in the layout, so a check keeps going while someone moves around the site. */
export function MailCheck({ due, composio }: { due: boolean; composio: boolean }) {
  const router = useRouter();
  const path = usePathname();
  const { progress, result } = useMail();
  const stop = useRef(false);

  const run = useCallback(async (asked: boolean) => {
    const work = async () => {
      stop.current = false;
      const t: Totals = { checked: 0, found: 0, returned: 0, failed: 0 };
      update({ progress: { ...t } });
      let next: string | undefined;
      let error: { error: string; reconnect?: MailApp } | undefined;
      try {
        for (let pages = 0; pages < MAX_PAGES; pages++) {
          const page = await ask({ next, failed: t.failed > 0 });
          if ("error" in page) { error = page; break; }
          for (const k of ["checked", "found", "returned", "failed"] as const) t[k] += page[k];
          update({ progress: { ...t } });
          // The page for building a wardrobe shows pieces as they turn up.
          if (page.found && window.location.pathname === "/wardrobe/add") router.refresh();
          next = page.next;
          if (!next || stop.current) break;
        }
        if (next && !error) await ask({ stop: true });
      } catch {
        // Leaving the site mid-check lands here too. The next visit carries on.
        error = { error: "The connection dropped. Anything already found is saved." };
      }
      update({ result: { ...t, ...error, asked, stopped: stop.current } });
      router.refresh();
    };
    // One check at a time, even with several tabs open.
    if (navigator.locks) await navigator.locks.request(LOCK, { ifAvailable: true }, async (lock) => { if (lock) await work(); });
    else await work();
  }, [router]);

  useEffect(() => { if (due) void run(false); }, [due, run]);

  useEffect(() => {
    const now = () => void run(true);
    // A tab left open for days still notices new orders: a refresh works out again whether a check is due.
    let seen = Date.now();
    const back = () => {
      if (document.visibilityState === "visible" && Date.now() - seen > 3600_000) { seen = Date.now(); router.refresh(); }
    };
    window.addEventListener(CHECK_NOW, now);
    document.addEventListener("visibilitychange", back);
    return () => { window.removeEventListener(CHECK_NOW, now); document.removeEventListener("visibilitychange", back); };
  }, [run, router]);

  // Looking them over is what the message asks for, so it has done its job.
  useEffect(() => { if (result && !result.error && path === "/wardrobe/review") update({}); }, [result, path]);
  useEffect(() => {
    const stopNow = () => { stop.current = true; };
    window.addEventListener(STOP, stopNow);
    return () => window.removeEventListener(STOP, stopNow);
  }, []);

  // The page for building a wardrobe says all this itself, and the landing page has a button that leads there.
  if (path === "/wardrobe/add" || path === "/welcome" || path === "/icloud") return null;

  if (progress) {
    return (
      <div className="mail"><div className="wide">
        <HueAtWork />
        <p role="status">{progress.checked ? `${progress.checked}${progress.of ? ` of ${progress.of}` : ""} emails read, ${items(progress.found)} found` : "Looking through your order emails"}</p>
        <button type="button" className="link" onClick={halt}>Stop</button>
      </div></div>
    );
  }
  if (!result) return null;
  const { found, returned, failed, error, reconnect, stopped, asked, icloud } = result;
  const news = found + returned > 0;
  // A check nobody asked for stays quiet unless there is something to say.
  if (!news && !reconnect && !stopped && !asked) return null;
  return (
    <div className="mail"><div className="wide">
      <p role={error ? "alert" : "status"}>
        {found > 0 ? `Found ${items(found)} in your order emails.` : returned > 0 ? "A return email matches something in your wardrobe." : !error && !stopped && "No new clothes in your email."}
        {found > 0 && returned > 0 && ` ${returned} may have gone back.`}
        {failed > 0 && ` ${failed} ${failed === 1 ? "email" : "emails"} could not be read${icloud ? "" : " and will be tried again"}.`}
        {stopped && (icloud ? " Stopped." : " Stopped. It carries on in a few hours, or you can turn it off under You.")}
        {error && ` ${error}`}
      </p>
      <span className="row">
        {reconnect && <Reconnect app={reconnect} composio={composio} />}
        {news && <Link className="link" href="/wardrobe/review">Review</Link>}
        <button type="button" className="link" onClick={() => update({})}>Close</button>
      </span>
    </div></div>
  );
}

const checkNow = () => window.dispatchEvent(new Event(CHECK_NOW));

/** The first step of building a wardrobe. It starts by itself as soon as someone has signed in. */
export function MailStep({ checked, starting, composio, nothing, seed }: { checked: string | null; starting: boolean; composio: boolean; nothing: boolean; seed: number }) {
  const { progress: now, result: last } = useMail();
  // The iCloud scan says its own piece, just below.
  const [progress, result] = [now?.icloud ? undefined : now, last?.icloud ? undefined : last];
  if (progress || (starting && !last)) {
    return (
      <div className="stack">
        <Working job="mail" seed={seed} />
        <progress aria-label="Reading your order emails" />
        <p role="status">
          {progress?.checked ? `${progress.checked} emails read, ${items(progress.found)} found so far.` : "Looking for order emails from the last three years."} Keep this page open.
        </p>
        {progress && <div><button type="button" className="link" onClick={halt}>Stop</button></div>}
      </div>
    );
  }
  if (result?.error) {
    return (
      <>
        <p className="error" role="alert">{result.found > 0 && `Found ${items(result.found)}, then stopped. `}{result.error}</p>
        {result.reconnect ? <Reconnect app={result.reconnect} composio={composio} /> : <button type="button" className="button quiet" onClick={checkNow}>Try again</button>}
      </>
    );
  }
  return (
    <>
      <p role="status">
        {nothing && !result?.found && !result?.failed ? "No clothes in this inbox. That is common if you buy in shops or order with another address."
          : result?.checked ? `${result.checked} emails read, ${items(result.found)} found.` : result ? "No new order emails about clothes." : checked ? `Last checked ${checked}.` : "Your emails have not been read yet."}
        {result && result.failed > 0 && ` ${result.failed} could not be read and will be tried again.`}
      </p>
      <button type="button" className="link" onClick={checkNow}>Check again</button>
    </>
  );
}

/** Kept so that a wrong password does not mean typing the address again. */
let mailbox: string | undefined;

/** Finds receipts in iCloud Mail. Apple has no "allow" button for this, so it takes a password made for the purpose. */
export function ICloudStep({ email, main, seed }: { email: string; main: boolean; seed: number }) {
  const router = useRouter();
  const { progress, result } = useMail();
  const [open, setOpen] = useState(false);
  if (progress?.icloud) {
    return (
      <div className="stack">
        <Working job="mail" seed={seed} />
        <progress aria-label="Reading your iCloud emails" {...(progress.of && { max: progress.of, value: progress.checked })} />
        <p role="status">{progress.of ? `${progress.checked} of ${progress.of} emails read, ${items(progress.found)} found so far.` : "Looking for order emails from the last three years."} If you switch apps, it carries on when you come back.</p>
        <div><button type="button" className="link" onClick={halt}>Stop</button></div>
      </div>
    );
  }
  const done = result?.icloud ? result : undefined;
  if (done && !done.error) {
    return (
      <>
        <p role="status">
          {done.found ? `${items(done.found)} found in ${done.checked} iCloud emails.` : done.checked ? `${done.checked} iCloud emails read, and nothing new in them.` : "No new order emails in iCloud."}
          {done.failed > 0 && ` ${done.failed} could not be read.`}
        </p>
        <p>DressUp has forgotten the password. You can now delete it at <a href="https://account.apple.com" target="_blank" rel="noopener">account.apple.com</a>.</p>
      </>
    );
  }
  if (!open && !done) return <button type="button" className={main ? "button" : "link"} disabled={Boolean(progress)} onClick={() => setOpen(true)}>{main ? "Scan my iCloud Mail" : "My receipts are in iCloud"}</button>;
  return <ICloudForm email={email} label="Scan once" error={done?.error} onReady={(address, password) => { void scanICloud(address, password, () => router.refresh()); }} />;
}

/** The same password signs a new person in and starts the scan, so they are asked once. */
export function ICloudStart() {
  const router = useRouter();
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  return (
    <ICloudForm email="" label="Build my wardrobe" error={error} pending={pending} onReady={(address, password) => start(async () => {
      setError(undefined);
      const res = await fetch("/api/icloud/sign-in", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: address, password }) }).catch(() => null);
      const body = (await res?.json().catch(() => null)) as { error?: string } | null;
      if (!res?.ok || !body) return setError(body?.error ?? "The connection dropped. Try again.");
      void scanICloud(address, password, () => router.refresh());
      router.push("/wardrobe/add");
      router.refresh();
    })} />
  );
}

function ICloudForm({ email, label, error, pending = false, onReady }: { email: string; label: string; error?: string; pending?: boolean; onReady: (address: string, password: string) => void }) {
  const [problem, setProblem] = useState<string>();
  return (
    <form className="icloud" aria-busy={pending} onSubmit={(e) => {
      e.preventDefault();
      const form = new FormData(e.currentTarget);
      const password = appPassword(String(form.get("app-code")));
      if (!password) return setProblem("That isn't an app-specific password. It has 16 lower-case letters, like abcd-efgh-ijkl-mnop.");
      setProblem(undefined);
      mailbox = String(form.get("mailbox")).trim();
      onReady(mailbox, password);
    }}>
      <p>Apple gives you a separate password for this. It takes about two minutes.</p>
      <ol>
        <li>Sign in at <a href="https://account.apple.com" target="_blank" rel="noopener">account.apple.com</a>.</li>
        <li>Under <strong>Sign-In and Security</strong>, choose <strong>App-Specific Passwords</strong>.</li>
        <li>Make one called DressUp and paste it here.</li>
      </ol>
      <label className="field">iCloud email address<input name="mailbox" type="email" required autoComplete="email" defaultValue={mailbox ?? (isAppleMail(email) ? email : "")} placeholder="you@icloud.com" /></label>
      <label className="field">App-specific password<input name="app-code" type="text" required autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} placeholder="abcd-efgh-ijkl-mnop" /></label>
      {(problem ?? error) && <p className="error" role="alert">{problem ?? error}</p>}
      <div className="row"><button className="button" disabled={pending}>{pending ? "Checking with Apple" : label}</button></div>
      <p className="small">This password can open your whole mailbox. DressUp uses it for one scan, looks only for order and return emails, and never saves it. Don&apos;t enter your normal Apple password.</p>
    </form>
  );
}

/** Holds the second step back until the first is finished, unless there is no first step to wait for.
 * Once open it stays open: a check starting later must not take the button away while someone is choosing photos. */
export function AfterMail({ waiting, children }: { waiting: boolean; children: ReactNode }) {
  const { progress, result } = useMail();
  const [open, setOpen] = useState(!waiting && !progress);
  if (!open && !progress && (!waiting || result)) setOpen(true);
  return !open ? <p className="soft">Next, once your emails are read.</p> : children;
}
