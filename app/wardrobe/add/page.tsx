import Link from "next/link";
import { GoogleButton, ReceiptImport } from "@/components/client";
import { CheckMail } from "@/components/mail";
import { PhotoImport } from "@/components/photos";
import { GarmentFields } from "@/components/garment-fields";
import { requireUser } from "@/lib/auth";
import { ConnectionResult, ConnectSteps, SignInFirst } from "@/components/connection";
import { composioConfigured } from "@/lib/composio";
import { getProfile } from "@/lib/data";
import { canUseAi, googleConfigured, missingGoogle } from "@/lib/env";
import { googleConnected } from "@/lib/google";

export default async function Add({ searchParams }: { searchParams: Promise<{ google?: string | string[] }> }) {
  const { google } = await searchParams;
  const composio = composioConfigured();
  const user = await requireUser();
  const ai = canUseAi(user);
  const connected = googleConfigured && !user.isAnonymous && (await googleConnected("gmail"));
  const calendar = composio && connected && (await googleConnected("googlecalendar"));
  const { mailAuto, mailCheckedAt, timezone } = await getProfile(user.id);
  const checked = mailCheckedAt && new Intl.DateTimeFormat("en", { timeZone: timezone, dateStyle: "medium", timeStyle: "short" }).format(mailCheckedAt);
  return (
    <div className="wide page">
      <h1>Add your clothes</h1>
      <p className="soft">Start with any of these. Each one fills in what the others miss.</p>
      <ConnectionResult outcome={google} />
      {composio && googleConfigured && !user.isAnonymous && <ConnectSteps gmail={connected} calendar={calendar} returned={google === "connected"} />}
      {googleConfigured && user.isAnonymous && <SignInFirst composio={composio} />}
      {!googleConfigured ? (
        <div className="banner"><p>Google sign-in is not set up on this site, so Gmail can&apos;t be connected yet. Its owner needs to add {missingGoogle.map((m, i) => <span key={m}>{i > 0 && " and "}<code>{m}</code></span>)} in the Vercel project settings, then redeploy. Ticking basics and adding by hand both work.</p></div>
      ) : !ai && !user.isAnonymous && <div className="banner"><p>Reading photos and receipts is not available for this account. Ticking basics and adding by hand both work.</p></div>}
      <div className="ways section">
        <section className="way first">
          <h2>Photos of you</h2>
          <p>Choose up to 400 at once, about a year. DressUp skips repeats, picks out the clothes, and asks you to point yourself out in group photos.</p>
          <p className="small">On an iPhone, search for your own name when the photos open, then slide across the pictures to select many. A big selection can take a minute to arrive.</p>
          <p className="small">Choose photos you are in. Clothes on a rail or bed work too, and so do screenshots of orders. An AI service reads the photos. DressUp doesn&apos;t recognise faces, and keeps only a small crop of each garment.</p>
          <PhotoImport disabled={!ai} account={user.id} />
        </section>
        <section className="way">
          <h2>Order emails</h2>
          <p>Once Gmail is connected, DressUp reads three years of order and return emails by itself, then looks for new ones when you visit. An AI service reads them. DressUp never sends, changes or deletes mail, and keeps the clothing details, not the emails.</p>
          {!googleConfigured ? <p className="soft">Google is not set up on this site yet.</p>
            : user.isAnonymous ? <GoogleButton mode="sign-in" composio={composio}>Sign in with Google</GoogleButton>
            : !connected ? composio ? <p className="soft">Connect Gmail at the top of this page to start.</p>
            : <GoogleButton mode="connect" composio={false}>Connect Gmail and Calendar</GoogleButton>
            : <><p>Connected.{!mailAuto && " Automatic checks are off. You can turn them on under You."}{checked && ` Last checked ${checked}.`}</p><div><CheckMail disabled={!ai} /></div></>}
        </section>
        <section className="way">
          <h2>Everyday basics</h2>
          <p>Tick the shoes, jeans and T-shirts you own from a page of pictures. It takes about a minute, and shoes are what the other ways miss most.</p>
          <div><Link className="button" href="/wardrobe/basics">Tick your basics</Link></div>
        </section>
      </div>
      <div className="narrow" style={{ marginInline: 0, width: "min(100%, 40rem)" }}>
        <section className="section"><h2>Paste a receipt</h2><ReceiptImport disabled={!ai} /></section>
        <section className="section"><h2>Add one item by hand</h2><GarmentFields /></section>
      </div>
    </div>
  );
}
