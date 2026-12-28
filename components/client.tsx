"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useFormStatus } from "react-dom";
import { useActionState, useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import {
  importReceiptText, loadSample, photosDone, saveGarment, savePictures, saveSettings, scanGmail, setTimezone,
  type FormState, type ImportResult,
} from "@/app/actions";
import { authClient } from "@/lib/auth-client";
import { GOOGLE_SCOPES } from "@/lib/google-scopes";
import { REASONS } from "@/lib/stylist/learn";
import { BATCH, cropArea, MAX_PHOTOS, readingSize, type PhotoResult } from "@/lib/photos";

/** A button that runs a server action and shows that it is working. */
export function ActionButton({ action, children, className = "button", confirm }: {
  action: () => Promise<void>; children: ReactNode; className?: string; confirm?: string;
}) {
  const [pending, start] = useTransition();
  return (
    <button
      type="button" className={className} disabled={pending} aria-busy={pending}
      onClick={() => { if (!confirm || window.confirm(confirm)) start(action); }}
    >
      {children}
    </button>
  );
}

/** Asks why an outfit is wrong. The answer changes what is offered straight away. */
export function NotForMe({ pieces, action }: { pieces: { id: string; name: string }[]; action: (reason: string, garmentId?: string) => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const send = (reason: string, id?: string) => start(async () => { await action(reason, id); setOpen(false); });
  return (
    <>
      <button type="button" className="button quiet" aria-expanded={open} onClick={() => setOpen(!open)}>Not for me</button>
      {open && (
        <div className="why" role="group" aria-label="What is wrong with it?">
          {Object.entries(REASONS).map(([key, label]) => <button key={key} type="button" disabled={pending} onClick={() => send(key)}>{label}</button>)}
          {pieces.map((p) => <button key={p.id} type="button" disabled={pending} onClick={() => send("item", p.id)}>Not the {p.name[0].toLowerCase() + p.name.slice(1)}</button>)}
        </div>
      )}
    </>
  );
}

/** Opens the shop directly, with its address untouched, and counts the visit. */
export function ShopLink({ href, kind, shop, promoted, children }: { href: string; kind: string; shop: string; promoted: boolean; children: ReactNode }) {
  const count = () => navigator.sendBeacon("/api/click", JSON.stringify({ kind, shop, promoted }));
  return <a className="tile product" href={href} target="_blank" rel="sponsored noopener" onClick={count} onAuxClick={count}>{children}</a>;
}

export function SignIn({ google }: { google: boolean }) {
  const router = useRouter();
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  const trySample = () => start(async () => {
    const { error } = await authClient.signIn.anonymous();
    if (error) {
      return setError(error.status === 429 ? "Too many tries at once. Wait ten seconds, then try again." : "The sample could not start. Reload the page and try again.");
    }
    await loadSample();
    router.replace("/");
  });
  const signIn = () => start(async () => {
    const { error } = await authClient.signIn.social({ provider: "google", callbackURL: "/" });
    if (error) setError("Google sign-in did not start. Try again.");
  });
  return (
    <div className="stack">
      <div className="row">
        {google && <button type="button" className="button" onClick={signIn} disabled={pending}>Sign in with Google</button>}
        <button type="button" className={google ? "button quiet" : "button"} onClick={trySample} disabled={pending} aria-busy={pending}>
          Try a sample wardrobe
        </button>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
    </div>
  );
}

export function GoogleButton({ mode, children }: { mode: "sign-in" | "connect"; children: ReactNode }) {
  const [error, setError] = useState<string>();
  const go = async () => {
    const { error } = mode === "sign-in"
      ? await authClient.signIn.social({ provider: "google", callbackURL: "/wardrobe/add" })
      : await authClient.linkSocial({ provider: "google", scopes: GOOGLE_SCOPES, callbackURL: "/wardrobe/add" });
    if (error) setError("Google did not open. Try again.");
  };
  return (
    <>
      <button type="button" className="button" onClick={go}>{children}</button>
      {error && <p className="error" role="alert">{error}</p>}
    </>
  );
}

export function SignOut() {
  return (
    <button type="button" className="button quiet" onClick={async () => { await authClient.signOut(); window.location.href = "/welcome"; }}>
      Sign out
    </button>
  );
}

export function TimezoneSync() {
  useEffect(() => { void setTimezone(Intl.DateTimeFormat().resolvedOptions().timeZone); }, []);
  return null;
}

function Result({ result }: { result?: ImportResult }) {
  if (!result) return null;
  if ("error" in result) return <p className="error" role="alert">{result.error}</p>;
  return (
    <p role="status">
      {result.found
        ? <>Found {result.found} {result.found === 1 ? "item" : "items"}. <Link href="/wardrobe/review">Review them</Link></>
        : "No new clothes found."}
      {result.returned > 0 && ` ${result.returned} ${result.returned === 1 ? "has" : "have"} a return email, so check ${result.returned === 1 ? "it" : "them"} first.`}
      {result.failed > 0 && ` ${result.failed} could not be read. Scan again to retry them.`}
    </p>
  );
}

export function GmailScan({ disabled }: { disabled: boolean }) {
  const [result, setResult] = useState<ImportResult>();
  const [progress, setProgress] = useState<{ checked: number; found: number }>();
  const stop = useRef(false);

  const scan = async () => {
    stop.current = false;
    setResult(undefined);
    let checked = 0, found = 0, returned = 0, failed = 0;
    let next: string | undefined;
    setProgress({ checked, found });
    try {
      do {
        const page = await scanGmail(next);
        if ("error" in page) { setResult(page); return; }
        checked += page.checked; found += page.found; returned += page.returned; failed += page.failed; next = page.next;
        setProgress({ checked, found });
      } while (next && !stop.current);
      setResult({ checked, found, returned, failed });
    } catch {
      setResult({ error: "The connection dropped. Anything already found is saved. Scan again to continue." });
    } finally {
      setProgress(undefined);
    }
  };

  return (
    <div className="stack">
      {progress ? (
        <div className="row">
          <p role="status">{progress.checked} emails read, {progress.found} items found</p>
          <button type="button" className="button quiet" onClick={() => { stop.current = true; }}>Stop after this batch</button>
        </div>
      ) : <div><button type="button" className="button" onClick={scan} disabled={disabled}>Scan Gmail</button></div>}
      <Result result={result} />
    </div>
  );
}

function draw(image: ImageBitmap, area: { x: number; y: number; width: number; height: number }, width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  canvas.getContext("2d")!.drawImage(image, area.x, area.y, area.width, area.height, 0, 0, canvas.width, canvas.height);
  return canvas;
}

const whole = (i: ImageBitmap) => ({ x: 0, y: 0, width: i.width, height: i.height });

interface PhotoRun { done: number; total: number; found: number; again: number; groups: number; unread: number }

/**
 * Takes many photos at once. Each is shrunk here, read in small batches, and forgotten:
 * only a crop of each garment is saved, cut from the original on this device.
 */
export function PhotoImport({ disabled }: { disabled: boolean }) {
  const [run, setRun] = useState<PhotoRun>();
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<string>();
  const [crops, setCrops] = useState<string[]>([]);
  const stop = useRef(false);

  const start = async (files: File[]) => {
    if (!files.length) return;
    const chosen = files.slice(0, MAX_PHOTOS);
    const totals: PhotoRun = { done: 0, total: chosen.length, found: 0, again: 0, groups: 0, unread: 0 };
    stop.current = false;
    setError(files.length > MAX_PHOTOS ? `Reading the first ${MAX_PHOTOS}. Add the rest afterwards.` : undefined);
    setCrops([]);
    setRun({ ...totals });
    setWorking(true);
    let failures = 0;
    for (let i = 0; i < chosen.length && !stop.current; i += BATCH) {
      const batch = chosen.slice(i, i + BATCH);
      const opened = (await Promise.all(batch.map((f) => createImageBitmap(f, { imageOrientation: "from-image" }).catch(() => null)))).filter((x) => x !== null);
      totals.unread += batch.length - opened.length;
      if (opened.length) {
        const sizes = opened.map((p) => readingSize(p.width, p.height));
        const body = new FormData();
        for (const [n, photo] of opened.entries()) {
          const canvas = draw(photo, whole(photo), sizes[n].width, sizes[n].height);
          const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.82));
          body.append("photo", blob!, "photo.jpg");
        }
        try {
          const response = await fetch("/api/photos", { method: "POST", body });
          const result: PhotoResult = await response.json();
          if ("error" in result) {
            totals.unread += opened.length;
            failures++;
            // Signed out or switched off will not get better by carrying on. Neither will two failures in a row.
            if (response.status < 500 || failures >= 2) { setError(result.error); stop.current = true; }
          } else {
            failures = 0;
            totals.found += result.found;
            totals.again += result.seenAgain;
            totals.groups += result.groups;
            const pictures = result.pictures.flatMap(({ id, photo, box }) => {
              const area = opened[photo] && cropArea(box, sizes[photo], opened[photo]);
              if (!area) return [];
              const scale = Math.min(1, 480 / Math.max(area.width, area.height));
              return [{ id, image: draw(opened[photo], area, area.width * scale, area.height * scale).toDataURL("image/jpeg", 0.8) }];
            });
            if (pictures.length) {
              await savePictures(pictures);
              setCrops((c) => [...c, ...pictures.map((p) => p.image)]);
            }
          }
        } catch {
          totals.unread += opened.length;
          setError("The connection dropped. Everything found so far is saved. Choose the remaining photos to carry on.");
          stop.current = true;
        }
        opened.forEach((p) => p.close());
      }
      totals.done = Math.min(chosen.length, i + BATCH);
      setRun({ ...totals });
    }
    await photosDone().catch(() => {});
    setWorking(false);
  };

  return (
    <div className="stack">
      {run && (
        <>
          {working && <progress max={run.total} value={run.done} aria-label="Photos read" />}
          <p role="status">
            {working ? `Reading ${run.total} ${run.total === 1 ? "photo" : "photos"}. ${run.found} new ${run.found === 1 ? "item" : "items"} so far.`
              : run.found || run.again ? `Found ${run.found} new ${run.found === 1 ? "item" : "items"}${run.again ? ` and recognised ${run.again} you already have` : ""}.` : "No clothes found in those photos."}
            {!working && run.groups > 0 && ` Skipped ${run.groups} group ${run.groups === 1 ? "photo" : "photos"}, because it isn't clear who is you. Crop them to yourself to include them.`}
            {!working && run.unread > 0 && ` ${run.unread} could not be read.`}
          </p>
          {crops.length > 0 && <div className="finds">{crops.slice(-14).map((c, i) => <img key={i} src={c} alt="" />)}</div>}
        </>
      )}
      {error && <p className="error" role="alert">{error}</p>}
      <div className="row">
        {working ? <button type="button" className="button quiet" onClick={() => { stop.current = true; }}>Stop after this batch</button> : (
          <>
            {run && run.found > 0 && <Link className="button" href="/wardrobe/review">Review what was found</Link>}
            <label className={`button file ${run?.found ? "quiet" : ""}`}>
              {run ? "Choose more photos" : "Choose photos"}
              <input type="file" accept="image/jpeg,image/png,image/webp" multiple disabled={disabled} onChange={(e) => { const files = [...(e.target.files ?? [])]; e.target.value = ""; void start(files); }} />
            </label>
          </>
        )}
      </div>
    </div>
  );
}

/** Ticked tiles with a running count on the button. `label` gets the ticked and unticked numbers. */
export function PickForm({ action, field, kind, children }: { action: (form: FormData) => Promise<void>; field: string; kind: "review" | "basics"; children: ReactNode }) {
  const ref = useRef<HTMLFormElement>(null);
  const [counts, setCounts] = useState<[on: number, off: number]>();
  const count = () => {
    const boxes = [...ref.current!.querySelectorAll<HTMLInputElement>(`input[name="${field}"]:not(:disabled)`)];
    const on = boxes.filter((b) => b.checked).length;
    setCounts([on, boxes.length - on]);
  };
  useEffect(count, [children, field]);
  const [on, off] = counts ?? [0, 0];
  const label = kind === "basics" ? (on ? `Add ${on} to my wardrobe` : "Tick what you own")
    : !on ? `Remove all ${off}` : off ? `Keep ${on}, remove ${off}` : `Keep all ${on}`;
  return (
    <form ref={ref} action={action} onChange={count} className={kind}>
      {children}
      <div className="dock"><Submit disabled={kind === "basics" && !on}>{label}</Submit></div>
    </form>
  );
}

function Submit({ children, disabled }: { children: ReactNode; disabled?: boolean }) {
  const { pending } = useFormStatus();
  return <button className="button" disabled={disabled || pending} aria-busy={pending}>{children}</button>;
}

export function ReceiptImport({ disabled }: { disabled: boolean }) {
  const [text, setText] = useState("");
  const [result, setResult] = useState<ImportResult>();
  const [pending, start] = useTransition();
  return (
    <form className="stack" onSubmit={(e) => { e.preventDefault(); start(async () => setResult(await importReceiptText(text))); }}>
      <label className="field">
        Receipt text
        <textarea rows={4} value={text} onChange={(e) => setText(e.target.value)} disabled={disabled} />
      </label>
      <div><button className="button quiet" disabled={disabled || pending} aria-busy={pending}>Read receipt</button></div>
      <Result result={result} />
    </form>
  );
}

function StateForm({ action, children }: { action: (s: FormState, f: FormData) => Promise<FormState>; children: ReactNode }) {
  const [state, submit, pending] = useActionState(action, null);
  return (
    <form action={submit} className="form" aria-busy={pending}>
      {children}
      {state?.error && <p className="error" role="alert">{state.error}</p>}
      {state?.saved && <p role="status">{state.saved}</p>}
    </form>
  );
}
export const GarmentForm = ({ children }: { children: ReactNode }) => <StateForm action={saveGarment}>{children}</StateForm>;
export const SettingsForm = ({ children }: { children: ReactNode }) => <StateForm action={saveSettings}>{children}</StateForm>;
