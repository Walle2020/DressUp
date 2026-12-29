"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useFormStatus } from "react-dom";
import { useActionState, useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import {
  connectGoogle, deleteAccount, importReceiptText, loadSample, saveGarment, saveSettings, setTimezone,
  type FormState,
} from "@/app/actions";
import { authClient } from "@/lib/auth-client";
import type { GoogleApp } from "@/lib/composio";
import { GOOGLE_SCOPES } from "@/lib/google-scopes";
import type { ImportResult } from "@/lib/mail";
import { REASONS } from "@/lib/stylist/learn";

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

export function SignIn({ google, composio }: { google: boolean; composio: boolean }) {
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
    const { error } = await authClient.signIn.social({ provider: "google", ...(!composio && { scopes: GOOGLE_SCOPES }), callbackURL: "/" });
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
      {google && <p className="small">{composio
        ? "Signing in shares only your name, email address and picture. You can connect Gmail and Calendar afterwards."
        : "Google will ask to let DressUp read your Gmail and Calendar. It finds clothes in your order emails, using an AI service, and checks for new ones when you visit. It can't send, change or delete anything."}</p>}
      {google && <p className="small"><Link href="/privacy">How DressUp uses your information</Link></p>}
      {error && <p className="error" role="alert">{error}</p>}
    </div>
  );
}

/** `composio` connects one service through Composio. Without it, Google sign-in covers both at once. */
export function GoogleButton({ mode, composio, app = "gmail", children }: {
  mode: "sign-in" | "connect"; composio: boolean; app?: GoogleApp; children: ReactNode;
}) {
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  const go = () => start(async () => {
    if (composio && mode === "connect") {
      const result = await connectGoogle(app).catch(() => ({ error: "The connection did not start. Try again in a minute." }));
      if ("error" in result) setError(result.error);
      else window.location.href = result.url;
      return;
    }
    const options = { provider: "google" as const, ...(!composio && { scopes: GOOGLE_SCOPES }), callbackURL: "/wardrobe/add" };
    const { error } = mode === "sign-in" ? await authClient.signIn.social(options) : await authClient.linkSocial(options);
    if (error) setError("Google did not open. Try again.");
  });
  return (
    <>
      <button type="button" className="button" onClick={go} disabled={pending} aria-busy={pending}>{children}</button>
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

export function DeleteAccount() {
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  const go = () => {
    if (!window.confirm("Delete your account, your wardrobe and your connections? This can't be undone.")) return;
    start(async () => {
      const problem = await deleteAccount().catch(() => "Your account could not be deleted just now. Try again in a minute.");
      if (problem) return setError(problem);
      await authClient.signOut().catch(() => {});
      window.location.href = "/welcome";
    });
  };
  return (
    <>
      <button type="button" className="link" onClick={go} disabled={pending} aria-busy={pending}>Delete account</button>
      {error && <p className="error" role="alert">{error}</p>}
    </>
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
    </p>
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
