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

/** Says what went wrong, after coming back from Google or Microsoft. */
export function ConnectionResult({ outcome }: { outcome: unknown }) {
  if (outcome === "other") return <div className="banner"><p className="error" role="alert">That is a different Google account, so it was not connected. Choose the one you signed in with.</p></div>;
  if (outcome === "failed") return <div className="banner"><p className="error" role="alert">That was not connected. Try again, and if you signed in with Google, choose the same account.</p></div>;
  if (outcome === "microsoft") return <div className="banner"><p className="error" role="alert">That was not connected. Try again, and choose the account with your Hotmail or Outlook.com address.</p></div>;
  return null;
}
