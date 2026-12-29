import Link from "next/link";
import { GoogleButton, ReceiptImport } from "@/components/client";
import { AccessNote, ConnectionResult } from "@/components/connection";
import { GarmentArt } from "@/components/garment-art";
import { GarmentFields } from "@/components/garment-fields";
import { CheckMail } from "@/components/mail";
import { PhotoImport } from "@/components/photos";
import { requireUser } from "@/lib/auth";
import { composioConfigured } from "@/lib/composio";
import { getGarments, getProfile } from "@/lib/data";
import { canUseAi, googleConfigured, missingGoogle } from "@/lib/env";
import { googleConnected } from "@/lib/google";

export default async function Add({ searchParams }: { searchParams: Promise<{ google?: string | string[] }> }) {
  const { google } = await searchParams;
  const user = await requireUser();
  const composio = composioConfigured();
  const ai = canUseAi(user);
  const guest = Boolean(user.isAnonymous);
  const [connected, garments, { mailCheckedAt, timezone }] = await Promise.all([
    googleConfigured && !guest && googleConnected("gmail"), getGarments(user.id), getProfile(user.id),
  ]);
  const found = garments.filter((g) => g.status === "review");
  const first = !garments.some((g) => g.status === "owned" && g.source !== "sample");
  const checked = mailCheckedAt && new Intl.DateTimeFormat("en", { timeZone: timezone, dateStyle: "medium", timeStyle: "short" }).format(mailCheckedAt);
  return (
    <div className="wide page">
      <h1>{first ? "Let's build your wardrobe" : "Add clothes"}</h1>
      <p className="lead">{first ? "Start with your order emails, then add photos to catch what they miss." : "New orders arrive by themselves once Gmail is connected. Photos catch the rest."}</p>
      <ConnectionResult outcome={google} />

      <div className="sources">
        <section>
          <h2>Your order emails</h2>
          <p>DressUp reads three years of orders and returns, and keeps the clothes, not the emails.</p>
          {!googleConfigured ? <p className="error">Google sign-in is not set up on this site. Its owner needs to add {missingGoogle.map((m, i) => <span key={m}>{i > 0 && " and "}<code>{m}</code></span>)} in the Vercel project settings, then redeploy.</p>
            : guest ? <div><GoogleButton mode="sign-in" composio={composio}>Sign in with Google</GoogleButton></div>
            : !connected ? <><div><GoogleButton mode="connect" composio={composio}>Connect Gmail</GoogleButton></div>{composio && <AccessNote app="Gmail" />}</>
            : <><p><strong>Gmail is connected.</strong>{checked && ` Last checked ${checked}.`}</p>{checked && <div><CheckMail disabled={!ai} /></div>}</>}
        </section>
        <section>
          <h2>Photos of you</h2>
          <p>Choose up to 400, about a year. DressUp skips repeats and picks out what you are wearing.</p>
          {ai ? <PhotoImport disabled={false} account={user.id} /> : googleConfigured && <p className="soft">{guest ? "Sign in first, then choose your photos." : "Reading photos is not available for this account."}</p>}
          <details>
            <summary>How to choose photos</summary>
            <p>Pick ones you are in. On an iPhone, search for your own name when the photos open, then slide across the pictures to select many. In group photos you&apos;ll be asked to point yourself out.</p>
            <p>An AI service reads the photos. DressUp doesn&apos;t recognise faces, and keeps only a small crop of each garment.</p>
          </details>
        </section>
      </div>

      {found.length > 0 && (
        <section className="section">
          <h2>{found.length} {found.length === 1 ? "piece" : "pieces"} found so far</h2>
          <ul className="arriving">
            {found.slice(-24).reverse().map((g) => <li key={g.id} className="art"><GarmentArt {...g} /></li>)}
          </ul>
          <div className="dock"><Link className="button" href="/wardrobe/review">See my wardrobe</Link></div>
        </section>
      )}

      <details className="others section">
        <summary>Other ways to add clothes</summary>
        <p><Link href="/wardrobe/basics">Tick your basics</Link> from a page of pictures. It takes a minute, and is the quickest way to add shoes.</p>
        <section className="section"><h2>Paste a receipt</h2><ReceiptImport disabled={!ai} /></section>
        <section className="section"><h2>Add one item by hand</h2><GarmentFields /></section>
      </details>
    </div>
  );
}
