import Link from "next/link";
import { GoogleButton, MicrosoftButton, ReceiptImport } from "@/components/client";
import { SignInWays } from "@/components/sign-in";
import { AccessNote, ConnectionResult } from "@/components/connection";
import { GarmentArt } from "@/components/garment-art";
import { GarmentFields } from "@/components/garment-fields";
import { AfterMail, ICloudStep, MailStep } from "@/components/mail";
import { PhotoImport } from "@/components/photos";
import { requireUser } from "@/lib/auth";
import { basicsFor } from "@/lib/basics";
import { composioConfigured } from "@/lib/composio";
import { getGarments, getProfile } from "@/lib/data";
import { canUseAi, googleConfigured, mailer, microsoftConfigured, missingGoogle } from "@/lib/env";
import { isAppleMail } from "@/lib/orders";
import { hasGoogle } from "@/lib/google";
import { mailboxes } from "@/lib/mailboxes";
import { Hue } from "@/components/hue";
import { spoken } from "@/lib/stylist/remarks";
import { COLORS } from "@/lib/wardrobe";

const NoGoogle = () => <p className="error">Google sign-in is not set up on this site. Its owner needs to add {missingGoogle.map((m, i) => <span key={m}>{i > 0 && " and "}<code>{m}</code></span>)} in the Vercel project settings, then redeploy.</p>;

export default async function Add({ searchParams }: { searchParams: Promise<{ google?: string | string[] }> }) {
  const { google } = await searchParams;
  const user = await requireUser();
  const composio = composioConfigured();
  const ai = canUseAi(user);
  const guest = Boolean(user.isAnonymous);
  const [boxes, member, garments, { mailAuto, mailCheckedAt, timezone, shopFor }] = await Promise.all([
    guest ? Promise.resolve([]) : mailboxes(user.id), !guest && hasGoogle(user.id), getGarments(user.id), getProfile(user.id),
  ]);
  const connected = boxes.length > 0;
  const found = garments.filter((g) => g.status === "review");
  const newest = found.at(-1);
  const first = !garments.some((g) => g.status === "owned" && g.source !== "sample");
  const checked = mailCheckedAt && new Intl.DateTimeFormat("en", { timeZone: timezone, dateStyle: "medium", timeStyle: "short" }).format(mailCheckedAt);
  // The layout starts the first check by itself.
  const starting = connected && ai && mailAuto && !mailCheckedAt;
  // Read, and empty: many people order with another address, or buy in shops.
  const nothing = Boolean(connected && mailCheckedAt) && !garments.some((g) => g.source === "gmail" || g.source === "receipt");
  const basics = basicsFor(shopFor).map(([, items]) => items);
  const peek = [basics[0][0], basics[1][0], basics[2][0], basics[0][5]].filter((b) => b);
  const apple = !guest && isAppleMail(user.email);
  const icloud = (main: boolean) => ai && !guest && <ICloudStep email={user.email} main={main} seed={Math.random()} />;
  const hotmail = microsoftConfigured && !guest && !boxes.includes("outlook") && <MicrosoftButton mode="connect" quiet>My receipts are in Hotmail or Outlook</MicrosoftButton>;
  // Someone whose email DressUp cannot read starts with photos.
  const elsewhere = !guest && !member && !apple && !connected;
  const orders = (
    <li key="orders">
      <h2>Your order emails</h2>
      {guest ? (
        <>
          <p>Sign in, and DressUp finds the clothes in your order emails.</p>
          <SignInWays google={googleConfigured} microsoft={microsoftConfigured} composio={composio} email={mailer.ready} ask="Where do they go?" />
        </>
      ) : connected ? <><MailStep checked={checked} starting={starting} composio={composio} nothing={nothing} seed={Math.random()} />{icloud(nothing)}{hotmail && <div>{hotmail}</div>}</>
        : (
          <>
            <p>DressUp reads three years of orders and returns, and keeps the clothes, not the emails.{!apple && googleConfigured && !composio && " If Google shows a box beside Gmail, tick it."}</p>
            {apple && icloud(true)}
            {googleConfigured ? <GoogleButton mode="connect" composio={composio} quiet={apple}>Connect Gmail</GoogleButton> : !ai && <NoGoogle />}
            {composio && googleConfigured && <AccessNote app="Gmail" />}
            {!apple && icloud(false)}
            {hotmail && <div>{hotmail}</div>}
          </>
        )}
    </li>
  );
  return (
    <div className="wide page">
      <div className="meet">
        <h1>{first ? "Let's build your wardrobe" : "Add clothes"}</h1>
        <Hue lines={[
          newest ? { says: `I've found ${found.length} ${found.length === 1 ? "piece" : "pieces"} so far. I like your ${spoken(newest)}.`, tint: newest.hex ?? COLORS[newest.color].hex }
            : { says: nothing ? "No clothes in your inbox? No problem. Show me instead." : first ? "Show me what you own and I'll do the sorting." : "Something new? Show me.", sky: "mild" },
          { says: "If a sleeve is all I can see, I leave it out. Spread the hangers for me.", sky: "warm" },
          { says: "Shoes are the easiest thing to miss. Tick yours in the last step.", sky: "cold" },
        ]} />
      </div>
      <ConnectionResult outcome={google} />

      <ol className="steps">
        {!elsewhere && orders}
        <li id="photos">
          <h2>Your photos</h2>
          {!ai ? <p className="soft">{guest ? "Next, once you have signed in." : "Reading photos is not available for this account."}</p> : (
            <AfterMail waiting={starting}>
              <PhotoImport disabled={false} account={user.id} />
              <details>
                <summary>What happens to your photos</summary>
                <p>In group photos you&apos;ll be asked to point yourself out.</p>
                <p>An AI service reads the photos. DressUp doesn&apos;t recognise faces, and keeps only a small crop of each garment.</p>
              </details>
            </AfterMail>
          )}
        </li>
        <li>
          <h2>Tick what you own</h2>
          <p>No photos needed. Tap the basics you have, shoes above all, and get your first outfits in a minute.</p>
          <Link className="ticks" href="/wardrobe/basics" aria-label="Tick what you own">
            {peek.map((b) => <span key={b.name} className="art"><GarmentArt name={b.name} kind={b.kind} color={b.color} decorative /></span>)}
          </Link>
          <Link className="button quiet" href="/wardrobe/basics">Tick what I own</Link>
        </li>
        {elsewhere && orders}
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
        <section className="section"><h2>Paste a receipt</h2><ReceiptImport disabled={!ai} /></section>
        <section className="section"><h2>Add one item by hand</h2><GarmentFields /></section>
      </details>
    </div>
  );
}
