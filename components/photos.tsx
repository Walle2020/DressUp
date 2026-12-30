"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useSyncExternalStore } from "react";
import { photoRun, type Ask } from "@/lib/photo-run";

const useRun = () => useSyncExternalStore(photoRun.subscribe, photoRun.snapshot, photoRun.blank);
const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function PhotoImport({ disabled, account }: { disabled: boolean; account: string }) {
  const run = useRun();
  const router = useRouter();
  useEffect(() => { if (run.found) router.refresh(); }, [run.found, router]);
  const { working, total, done, found, again, repeats, before, unread, asks, finds, error } = run;
  const notes = [
    repeats > 0 && `Skipped ${count(repeats, "repeat")}.`,
    before > 0 && `${before === total ? "All of them were" : `${before} ${before === 1 ? "was" : "were"}`} already read on an earlier visit.`,
    unread > 0 && `${unread} could not be read.`,
  ].filter(Boolean).join(" ");
  return (
    <div className="stack">
      {working && <progress max={total} value={done} aria-label="Photos read" />}
      {(working || total > 0) && (
        <p role="status">
          {working ? `${done} of ${count(total, "photo")} read, ${count(found, "new item")} so far. You can use the rest of DressUp, but keep it open.`
            : found || again ? `Found ${count(found, "new item")}${again ? ` and recognised ${again} you already have` : ""}. ${notes}`
            : notes || "No clothes found in those photos."}
        </p>
      )}
      {finds.length > 0 && <div className="finds">{finds.map((c, i) => <img key={i} src={c} alt="" />)}</div>}
      {error && <p className="error" role="alert">{error}</p>}
      {asks[0] && <WhoIsYou key={asks[0].id} ask={asks[0]} left={asks.length} />}
      <div className="row">
        {working ? <button type="button" className="button quiet" onClick={() => photoRun.stop()}>Stop</button> : (
          <>
            <label className={`button file ${total ? "quiet" : ""}`}>
              {total ? "Choose more photos" : "Choose photos"}
              <input
                type="file" accept="image/jpeg,image/png,image/webp" multiple disabled={disabled}
                onChange={(e) => { const files = [...(e.target.files ?? [])]; e.target.value = ""; photoRun.start(files, account); }}
              />
            </label>
            {before > 0 && <button type="button" className="link" onClick={() => photoRun.repeat()}>Read them all again</button>}
          </>
        )}
      </div>
    </div>
  );
}

function WhoIsYou({ ask, left }: { ask: Ask; left: number }) {
  const { url, size, people } = ask;
  return (
    <section className="who" aria-label="Group photos">
      <h3>Which one is you?</h3>
      <p>Tap yourself and DressUp reads only your clothes. {left > 1 && `${left} group photos to go.`}</p>
      <div className="people">
        <img src={url} width={size.width} height={size.height} style={{ height: "auto", width: "auto" }} alt={`Group photo with ${count(people.length, "person", "people")} outlined`} />
        {people.map(([x1, y1, x2, y2], i) => (
          <button
            key={i} type="button" aria-label={`Person ${i + 1} from the left`} onClick={() => photoRun.answer(ask.id, i)}
            style={{ left: `${(x1 / size.width) * 100}%`, top: `${(y1 / size.height) * 100}%`, width: `${((x2 - x1) / size.width) * 100}%`, height: `${((y2 - y1) / size.height) * 100}%` }}
          />
        ))}
      </div>
      <div className="row">
        <button type="button" className="button quiet" onClick={() => photoRun.answer(ask.id, null)}>I&apos;m not outlined</button>
        {left > 1 && <button type="button" className="link" onClick={() => photoRun.skipAll()}>Skip all {left}</button>}
      </div>
    </section>
  );
}

/** In the layout: shows progress on other pages, and warns before a reload would lose it. */
export function PhotoStrip() {
  const { working, total, done, asks } = useRun();
  const router = useRouter();
  const path = usePathname();
  const was = useRef(false);
  const busy = working || asks.length > 0;

  useEffect(() => {
    if (was.current && !working) router.refresh();
    was.current = working;
  }, [working, router]);
  useEffect(() => {
    if (!busy) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [busy]);

  if (!busy || path === "/wardrobe/add" || path === "/welcome") return null;
  return (
    <div className="mail"><div className="wide">
      <p role="status">{working ? `${done} of ${count(total, "photo")} read` : `${count(asks.length, "group photo needs", "group photos need")} you to point yourself out`}</p>
      <Link className="link" href="/wardrobe/add">{working ? "See progress" : "Point yourself out"}</Link>
    </div></div>
  );
}
