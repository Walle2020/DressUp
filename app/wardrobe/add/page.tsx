import Link from "next/link";
import { GoogleButton, ReceiptImport } from "@/components/client";
import { AccessNote, ConnectionResult } from "@/components/connection";
import { GarmentArt } from "@/components/garment-art";
import { GarmentFields } from "@/components/garment-fields";
import { AfterMail, MailStep } from "@/components/mail";
import { PhotoImport } from "@/components/photos";
import { requireUser } from "@/lib/auth";
import { composioConfigured } from "@/lib/composio";
import { getGarments, getProfile } from "@/lib/data";
import { canUseAi, googleConfigured, missingGoogle } from "@/lib/env";
import { googleConnected } from "@/lib/google";
import { Hue } from "@/components/hue";
import { spoken } from "@/lib/stylist/remarks";
import { COLORS } from "@/lib/wardrobe";

export default async function Add({ searchParams }: { searchParams: Promise<{ google?: string | string[] }> }) {
  const { google } = await searchParams;
  const user = await requireUser();
  const composio = composioConfigured();
  const ai = canUseAi(user);
  const guest = Boolean(user.isAnonymous);
  const [connected, garments, { mailAuto, mailCheckedAt, timezone }] = await Promise.all([
    googleConfigured && !guest && googleConnected("gmail"), getGarments(user.id), getProfile(user.id),
  ]);
  const found = garments.filter((g) => g.status === "review");
  const newest = found.at(-1);
  const first = !garments.some((g) => g.status === "owned" && g.source !== "sample");
  const checked = mailCheckedAt && new Intl.DateTimeFormat("en", { timeZone: timezone, dateStyle: "medium", timeStyle: "short" }).format(mailCheckedAt);
  // The layout starts the first check by itself.
  const starting = connected && ai && mailAuto && !mailCheckedAt;
  return (
    <div className="wide page">
      <div className="meet">
        <h1>{first ? "Let's build your wardrobe" : "Add clothes"}</h1>
        <Hue lines={[
          newest ? { says: `I've found ${found.length} ${found.length === 1 ? "piece" : "pieces"} so far. I like your ${spoken(newest)}.`, tint: newest.hex ?? COLORS[newest.color].hex }
            : { says: first ? "Show me what you own and I'll do the sorting." : "Something new? Show me.", sky: "mild" },
          { says: "One garment laid flat gives me the cleanest picture.", sky: "warm" },
          { says: "Shoes are the easiest thing to miss. You can tick yours at the bottom of this page.", sky: "cold" },
        ]} />
      </div>
      <ConnectionResult outcome={google} />

      <ol className="steps">
        <li>
          <h2>Your order emails</h2>
          {!googleConfigured ? <p className="error">Google sign-in is not set up on this site. Its owner needs to add {missingGoogle.map((m, i) => <span key={m}>{i > 0 && " and "}<code>{m}</code></span>)} in the Vercel project settings, then redeploy.</p>
            : connected ? <MailStep checked={checked} starting={starting} composio={composio} seed={Math.random()} />
            : (
              <>
                <p>DressUp reads three years of orders and returns, and keeps the clothes, not the emails.{!guest && !composio && " If Google shows a box beside Gmail, tick it."}</p>
                <GoogleButton mode={guest ? "sign-in" : "connect"} composio={composio}>{guest ? "Sign in with Google" : "Connect Gmail"}</GoogleButton>
                {composio && !guest && <AccessNote app="Gmail" />}
              </>
            )}
        </li>
        <li>
          <h2>Photos of you</h2>
          {!ai ? <p className="soft">{guest ? "Next, once you have signed in." : "Reading photos is not available for this account."}</p> : (
            <AfterMail waiting={starting}>
              <p>These catch what your emails miss, such as anything bought in a shop. DressUp reads the newest 100 you choose.</p>
              <p><strong>No need to pick them one by one.</strong> On an iPhone, search your photos for your own name, then touch one picture and slide your finger across the rest.</p>
              <PhotoImport disabled={false} account={user.id} />
              <details>
                <summary>What happens to your photos</summary>
                <p>In group photos you&apos;ll be asked to point yourself out.</p>
                <p>An AI service reads the photos. DressUp doesn&apos;t recognise faces, and keeps only a small crop of each garment.</p>
              </details>
            </AfterMail>
          )}
        </li>
      </ol>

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
