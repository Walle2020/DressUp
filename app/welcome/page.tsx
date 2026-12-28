import { redirect } from "next/navigation";
import { SignIn } from "@/components/client";
import { GarmentArt } from "@/components/garment-art";
import { currentUser } from "@/lib/auth";
import { googleConfigured, missingSetup } from "@/lib/env";
import { SAMPLE } from "@/lib/sample";

export default async function Welcome() {
  const missing = missingSetup();
  if (!missing.length && (await currentUser())) redirect("/");
  return (
    <section className="welcome">
      <ul className="rail long" aria-hidden="true">
        {SAMPLE.filter((s) => s.kind !== "sneakers" && s.kind !== "boots").slice(0, 12).map((s) => <li key={s.name}><GarmentArt {...s} /></li>)}
      </ul>
      <h1>Get dressed from the clothes you already own</h1>
      <p>DressUp builds your wardrobe from order receipts and photos, then suggests two outfits a day to suit the weather, your calendar and what you wore recently.</p>
      {missing.length ? (
        <div className="empty">
          <h2>One step left to set up this site</h2>
          <p>In the Vercel project settings, add {missing.map((m, i) => <span key={m}>{i > 0 && " and "}<code>{m}</code></span>)}, then redeploy. The README explains where each one comes from.</p>
        </div>
      ) : <SignIn google={googleConfigured} />}
    </section>
  );
}
