"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useFormStatus } from "react-dom";
import { useActionState, useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import {
  connectGoogle, deleteAccount, importReceiptText, loadSample, saveCity, saveGarment, saveSettings, setTimezone,
  type FormState,
} from "@/app/actions";
import { authClient } from "@/lib/auth-client";
import type { GoogleApp } from "@/lib/composio";
import { Working } from "@/components/working";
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

export function SignIn({ google, composio, guest, example }: { google: boolean; composio: boolean; guest: boolean; example: boolean }) {
  const router = useRouter();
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
      <div className="row">
        {google && <GoogleButton mode="sign-in" composio={composio}>Build my wardrobe</GoogleButton>}
        {example && <button type="button" className={google ? "link" : "button"} onClick={trySample} disabled={pending} aria-busy={pending}>See an example</button>}
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      {google && (
        <p className="small">
          {composio ? "Starts with your Google account." : "Google will ask to share your email. DressUp only reads messages about clothes you ordered or returned."}{" "}
          <Link href="/privacy">How DressUp uses your information</Link>
        </p>
      )}
    </div>
  );
}

/** Asked on Today, where it makes the difference. */
export function CityForm() {
  const [state, action] = useActionState(saveCity, null);
  return (
    <form action={action} className="city">
      <label className="field">Where are you today?<input name="city" autoComplete="address-level2" placeholder="For example, Chicago" required /></label>
      <Submit>Use my weather</Submit>
      {state?.error && <p className="error" role="alert">{state.error}</p>}
    </form>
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
    // Today sends anyone without clothes to build their wardrobe first.
    const home = app === "gmail" ? "/wardrobe/add" : "/you";
    const options = {
      provider: "google" as const, ...(!composio && { scopes: [GOOGLE_SCOPES[app]] }),
      callbackURL: window.location.pathname === "/welcome" ? "/today" : home,
      ...(mode === "connect" && { errorCallbackURL: `${home}?google=failed` }),
    };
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

export function SignOut({ className = "button quiet" }: { className?: string }) {
  return (
    <button type="button" className={className} onClick={async () => { await authClient.signOut(); window.location.href = "/welcome"; }}>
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
    : !on ? "None of these are mine" : `Save ${on} ${on === 1 ? "piece" : "pieces"}${off ? `, leave out ${off}` : ""}`;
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
      {pending && <><Working job="receipt" /><p role="status">Reading your receipt.</p></>}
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
