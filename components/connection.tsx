import Link from "next/link";
import { GoogleButton } from "@/components/client";

/** What Google and Composio will ask for, said before anyone is sent there. */
export function AccessNote({ app }: { app: "Gmail" | "Calendar" }) {
  return (
    <p className="small">
      You connect through Composio, the service that holds the permission for DressUp, so Google&apos;s page shows its name.
      It may ask for wider access than DressUp uses. DressUp only reads {app === "Gmail" ? "order and return emails" : "event titles and times"}, and never sends, changes or deletes anything.
      Use the same Google account you signed in with.
    </p>
  );
}

/** Says what went wrong, after coming back from Google. */
export function ConnectionResult({ outcome }: { outcome: unknown }) {
  if (outcome === "other") return <div className="banner"><p className="error" role="alert">That is a different Google account, so it was not connected. Choose the one you signed in with.</p></div>;
  if (outcome === "failed") return <div className="banner"><p className="error" role="alert">The connection was not finished. Try again.</p></div>;
  return null;
}

/** For guests, who have no Google address to match a mailbox to. */
export function SignInFirst({ composio }: { composio: boolean }) {
  return (
    <section className="banner">
      <div className="stack">
        <h2>Sign in to use your email and photos</h2>
        <p>You are using a guest account. Sign in with Google{composio ? ", then connect Gmail," : ""} and DressUp finds the clothes in your order emails. Anything you added yourself comes with you.</p>
        <div><GoogleButton mode="sign-in" composio={composio}>Sign in with Google</GoogleButton></div>
      </div>
    </section>
  );
}

/** Leads a new person through both connections, one after the other. */
export function ConnectSteps({ gmail, calendar, returned }: { gmail: boolean; calendar: boolean; returned: boolean }) {
  if (gmail && calendar) {
    return returned && (
      <div className="banner">
        <p role="status">Gmail and Calendar are connected.</p>
        <Link className="link" href="/">See today&apos;s outfits</Link>
      </div>
    );
  }
  return (
    <section className="banner">
      <div className="stack">
        <h2>{gmail ? "Gmail is connected. Now your calendar" : "Start by connecting Gmail"}</h2>
        <p>Step {gmail ? "2" : "1"} of 2. {gmail ? "Outfits will suit your meetings and events." : "DressUp finds the clothes you bought in your order emails."}</p>
        <div>{gmail
          ? <GoogleButton mode="connect" composio app="googlecalendar">Connect Calendar</GoogleButton>
          : <GoogleButton mode="connect" composio>Connect Gmail</GoogleButton>}</div>
        <AccessNote app={gmail ? "Calendar" : "Gmail"} />
      </div>
    </section>
  );
}
