"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { GoogleButton } from "@/components/client";
import { HueAtWork, Working } from "@/components/working";
import type { ImportResult } from "@/lib/mail";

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

type Outcome = { asked: boolean; stopped?: boolean; error?: string; reconnect?: boolean } & Totals;
type State = { progress?: Totals; result?: Outcome };

/** Shared by the bar in the layout and the page for building a wardrobe. */
let state: State = {};
const IDLE: State = {};
const listeners = new Set<() => void>();
const update = (next: State) => { state = next; listeners.forEach((l) => l()); };
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
const useMail = () => useSyncExternalStore(subscribe, () => state, () => IDLE);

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
      let error: { error: string; reconnect?: boolean } | undefined;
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
  if (path === "/wardrobe/add" || path === "/welcome") return null;

  if (progress) {
    return (
      <div className="mail"><div className="wide">
        <HueAtWork />
        <p role="status">{progress.checked ? `${progress.checked} emails read, ${items(progress.found)} found` : "Looking through your order emails"}</p>
        <button type="button" className="link" onClick={halt}>Stop</button>
      </div></div>
    );
  }
  if (!result) return null;
  const { found, returned, failed, error, reconnect, stopped, asked } = result;
  const news = found + returned > 0;
  // A check nobody asked for stays quiet unless there is something to say.
  if (!news && !reconnect && !stopped && !asked) return null;
  return (
    <div className="mail"><div className="wide">
      <p role={error ? "alert" : "status"}>
        {found > 0 ? `Found ${items(found)} in your order emails.` : returned > 0 ? "A return email matches something in your wardrobe." : !error && !stopped && "No new clothes in your email."}
        {found > 0 && returned > 0 && ` ${returned} may have gone back.`}
        {failed > 0 && ` ${failed} ${failed === 1 ? "email" : "emails"} could not be read and will be tried again.`}
        {stopped && " Stopped. It carries on in a few hours, or you can turn it off under You."}
        {error && ` ${error}`}
      </p>
      <span className="row">
        {reconnect && <GoogleButton mode="connect" composio={composio}>Connect Gmail</GoogleButton>}
        {news && <Link className="link" href="/wardrobe/review">Review</Link>}
        <button type="button" className="link" onClick={() => update({})}>Close</button>
      </span>
    </div></div>
  );
}

const checkNow = () => window.dispatchEvent(new Event(CHECK_NOW));

/** The first step of building a wardrobe. It starts by itself as soon as someone has signed in. */
export function MailStep({ checked, starting, composio, nothing, seed }: { checked: string | null; starting: boolean; composio: boolean; nothing: boolean; seed: number }) {
  const { progress, result } = useMail();
  if (progress || (starting && !result)) {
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
        {result.reconnect ? <GoogleButton mode="connect" composio={composio}>Connect Gmail</GoogleButton> : <button type="button" className="button quiet" onClick={checkNow}>Try again</button>}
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

/** Holds the second step back until the first is finished, unless there is no first step to wait for.
 * Once open it stays open: a check starting later must not take the button away while someone is choosing photos. */
export function AfterMail({ waiting, children }: { waiting: boolean; children: ReactNode }) {
  const { progress, result } = useMail();
  const [open, setOpen] = useState(!waiting && !progress);
  if (!open && !progress && (!waiting || result)) setOpen(true);
  return !open ? <p className="soft">Next, once your emails are read.</p> : children;
}
