"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import {
  importPhoto, importReceiptText, loadSample, saveGarment, saveSettings, scanGmail, setTimezone,
  type FormState, type ImportResult,
} from "@/app/actions";
import { authClient } from "@/lib/auth-client";
import { GOOGLE_SCOPES } from "@/lib/google-scopes";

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
        ? <>Found {result.found} {result.found === 1 ? "item" : "items"}. <a href="/wardrobe">Review them in your wardrobe</a></>
        : "No new clothes found."}
      {result.returned > 0 && ` ${result.returned} ${result.returned === 1 ? "has" : "have"} a return email, so check ${result.returned === 1 ? "it" : "them"} first.`}
      {result.failed > 0 && ` ${result.failed} could not be read. Scan again to retry them.`}
    </p>
  );
}

export function GmailScan() {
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
      ) : <div><button type="button" className="button" onClick={scan}>Scan Gmail</button></div>}
      <Result result={result} />
    </div>
  );
}

function shrink(image: ImageBitmap, size: number, quality: number) {
  const scale = Math.min(1, size / Math.max(image.width, image.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  canvas.getContext("2d")!.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", quality);
}

export function PhotoImport({ disabled }: { disabled: boolean }) {
  const [result, setResult] = useState<ImportResult>();
  const [pending, start] = useTransition();
  const onFile = (file?: File) => file && start(async () => {
    setResult(undefined);
    try {
      const image = await createImageBitmap(file, { imageOrientation: "from-image" });
      setResult(await importPhoto(shrink(image, 1400, 0.82).split(",")[1], shrink(image, 280, 0.7)));
    } catch {
      setResult({ error: "This browser can't open that photo. Try a JPEG or PNG." });
    }
  });
  return (
    <div className="stack">
      <label className="field">
        Photo of one or more items
        <input type="file" accept="image/*" disabled={disabled || pending} onChange={(e) => onFile(e.target.files?.[0])} />
      </label>
      {pending && <p role="status">Looking at your photo</p>}
      <Result result={result} />
    </div>
  );
}

export function ReceiptImport({ disabled }: { disabled: boolean }) {
  const [text, setText] = useState("");
  const [result, setResult] = useState<ImportResult>();
  const [pending, start] = useTransition();
  return (
    <form className="stack" onSubmit={(e) => { e.preventDefault(); start(async () => setResult(await importReceiptText(text))); }}>
      <label className="field">
        Receipt text
        <textarea rows={5} value={text} onChange={(e) => setText(e.target.value)} disabled={disabled} />
      </label>
      <div><button className="button quiet" disabled={disabled || pending} aria-busy={pending}>Read receipt</button></div>
      <Result result={result} />
    </form>
  );
}

function StateForm({ action, children }: { action: (s: FormState, f: FormData) => Promise<FormState>; children: ReactNode }) {
  const [state, submit, pending] = useActionState(action, null);
  return (
    <form action={submit} className="stack" aria-busy={pending}>
      {children}
      {state?.error && <p className="error" role="alert">{state.error}</p>}
      {state?.saved && <p role="status">{state.saved}</p>}
    </form>
  );
}
export const GarmentForm = ({ children }: { children: ReactNode }) => <StateForm action={saveGarment}>{children}</StateForm>;
export const SettingsForm = ({ children }: { children: ReactNode }) => <StateForm action={saveSettings}>{children}</StateForm>;
