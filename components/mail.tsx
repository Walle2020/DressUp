"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { GoogleButton } from "@/components/client";
import type { ImportResult } from "@/lib/mail";

const CHECK_NOW = "dressup:check-mail";
const LOCK = "dressup-mail";
/** Stops a very full mailbox from running for hours. The next check carries on from there. */
const MAX_PAGES = 50;

type Totals = { checked: number; found: number; returned: number; failed: number };

const ask = async (body: object): Promise<ImportResult> => {
  const res = await fetch("/api/mail", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  return res.json();
};
const items = (n: number) => `${n} ${n === 1 ? "item" : "items"}`;

/** Lives in the layout, so a check keeps going while someone moves around the site. */
export function MailCheck({ due, composio }: { due: boolean; composio: boolean }) {
  const router = useRouter();
  const path = usePathname();
  const [progress, setProgress] = useState<Totals>();
  const [result, setResult] = useState<{ asked: boolean; stopped?: boolean; error?: string; reconnect?: boolean } & Totals>();
  const stop = useRef(false);

  const run = useCallback(async (asked: boolean) => {
    const work = async () => {
      stop.current = false;
      setResult(undefined);
      const t: Totals = { checked: 0, found: 0, returned: 0, failed: 0 };
      setProgress({ ...t });
      let next: string | undefined;
      let error: { error: string; reconnect?: boolean } | undefined;
      try {
        for (let pages = 0; pages < MAX_PAGES; pages++) {
          const page = await ask({ next, failed: t.failed > 0 });
          if ("error" in page) { error = page; break; }
          for (const k of ["checked", "found", "returned", "failed"] as const) t[k] += page[k];
          setProgress({ ...t });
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
      setProgress(undefined);
      setResult({ ...t, ...error, asked, stopped: stop.current });
      router.refresh();
    };
    // One check at a time, even with several tabs open.
    if (navigator.locks) await navigator.locks.request(LOCK, { ifAvailable: true }, async (lock) => { if (lock) await work(); });
    else await work();
  }, [router]);

  // eslint-disable-next-line react-hooks/set-state-in-effect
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
  if (result && !result.error && path === "/wardrobe/review") setResult(undefined);

  if (progress) {
    return (
      <div className="mail"><div className="wide">
        <p role="status">{progress.checked ? `${progress.checked} emails read, ${items(progress.found)} found` : "Looking through your order emails"}</p>
        <button type="button" className="link" onClick={() => { stop.current = true; }}>Stop</button>
      </div></div>
    );
  }
  if (!result) return null;
  const { found, returned, failed, error, reconnect, stopped, asked } = result;
  const news = found + returned > 0;
  // A check nobody asked for stays quiet unless there is something to say.
  if (!news && !reconnect && !stopped && !asked) return null;
  if (news && !error && path === "/wardrobe/add") return null;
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
        {reconnect && <GoogleButton mode="connect" composio={composio}>Connect Google</GoogleButton>}
        {news && <Link className="link" href="/wardrobe/review">Review</Link>}
        <button type="button" className="link" onClick={() => setResult(undefined)}>Close</button>
      </span>
    </div></div>
  );
}

export function CheckMail({ disabled }: { disabled: boolean }) {
  return <button type="button" className="button quiet" disabled={disabled} onClick={() => window.dispatchEvent(new Event(CHECK_NOW))}>Check now</button>;
}
