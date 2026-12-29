import { redirect } from "next/navigation";
import { SignIn } from "@/components/client";
import { GarmentArt } from "@/components/garment-art";
import { currentUser } from "@/lib/auth";
import { composioConfigured } from "@/lib/composio";
import { googleConfigured, missingSetup } from "@/lib/env";
import { SAMPLE } from "@/lib/sample";

const PARADE = ["Camel wool coat", "White Oxford shirt", "Dark jeans", "Navy merino sweater", "Olive linen shirt", "Beige chinos", "Denim jacket", "Burgundy T-shirt", "Navy polo"];

export default async function Welcome() {
  const missing = missingSetup();
  if (!missing.length && (await currentUser())) redirect("/");
  return (
    <>
      <section className="welcome">
        <div className="wide">
          <h1>Get dressed from the clothes you already own</h1>
          <p>DressUp learns your wardrobe from your photos and order emails, then picks two outfits a day for the weather, your calendar and what you wore last.</p>
          {missing.length ? (
            <div className="empty">
              <h2>One step left to set up this site</h2>
              <p>In the Vercel project settings, add {missing.map((m, i) => <span key={m}>{i > 0 && " and "}<code>{m}</code></span>)}, then redeploy. The README explains where each one comes from.</p>
            </div>
          ) : <SignIn google={googleConfigured} composio={composioConfigured()} />}
        </div>
        <ul className="parade" aria-hidden="true">
          {PARADE.map((n) => SAMPLE.find((s) => s.name === n)!).map((s) => <li key={s.name}><GarmentArt {...s} /></li>)}
        </ul>
      </section>
      <section className="wide steps section">
        <div><h2>Your clothes, collected</h2><p className="soft">DressUp reads your order emails and any photos you choose, sorts what it finds, and asks you to confirm what is yours.</p></div>
        <div><h2>Two outfits a day</h2><p className="soft">Each fits the forecast, the kind of day and your calendar, and says why it was picked.</p></div>
        <div><h2>Buy less, better</h2><p className="soft">See the few pieces that would make the most new outfits with what you have.</p></div>
      </section>
    </>
  );
}
