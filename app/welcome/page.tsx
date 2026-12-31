import { redirect } from "next/navigation";
import Link from "next/link";
import { SignOut } from "@/components/client";
import { Figure } from "@/components/figure";
import { GarmentArt } from "@/components/garment-art";
import { Hue } from "@/components/hue";
import { Rail } from "@/components/rail";
import { SignIn } from "@/components/sign-in";
import { currentUser } from "@/lib/auth";
import { composioConfigured } from "@/lib/composio";
import { getGarments, hasWardrobe } from "@/lib/data";
import { googleConfigured, mailer, microsoftConfigured, missingSetup } from "@/lib/env";
import { googleConnected, hasGoogle } from "@/lib/google";
import { SAMPLE } from "@/lib/sample";
import { signInError } from "@/lib/sign-in-error";

const named = (...names: string[]) => names.map((n) => SAMPLE.find((s) => s.name === n)!);

const ORDERS = [
  { shop: "Order confirmed", line: "Merino crew neck, navy", piece: "Navy merino sweater" },
  { shop: "Your receipt", line: "Stretch chino, stone", piece: "Beige chinos" },
  { shop: "A photo from Saturday", line: "You, in a denim jacket", piece: "Denim jacket" },
];
const DAYS = [
  { sky: "cold", day: "Tuesday", brief: "41° and dry, a workday", pieces: ["Camel wool coat", "Light blue poplin shirt", "Dark jeans", "Brown Chelsea boots"] },
  { sky: "warm", day: "Saturday", brief: "74° and clear, a day off", pieces: ["Olive linen shirt", "Navy shorts", "White sneakers"] },
];

export default async function Welcome({ searchParams }: { searchParams: Promise<{ error?: string | string[]; from?: string | string[] }> }) {
  const { error, from } = await searchParams;
  const missing = missingSetup();
  const user = missing.length ? null : await currentUser();
  if (user && (await hasWardrobe(user.id))) redirect("/today");
  const member = user && !user.isAnonymous ? user : null;
  const found = member ? (await getGarments(member.id)).filter((g) => g.status === "review").length : 0;
  // Someone signed in without Gmail goes through Google again, which is where they allow it.
  const ready = member && (found > 0 || !googleConfigured || !(await hasGoogle(member.id)) || (await googleConnected("gmail")));
  const failed = missing.length ? null : await signInError(error, from === "microsoft" ? "Microsoft" : "Google");
  const start = missing.length ? (
    <p>One step left to set up this site: in the Vercel project settings, add {missing.map((m, i) => <span key={m}>{i > 0 && " and "}<code>{m}</code></span>)}, then redeploy.</p>
  ) : (
    <div>
      {ready ? <Link className="button" href={found ? "/wardrobe/review" : "/wardrobe/add"}>{found ? `See the ${found} ${found === 1 ? "piece" : "pieces"} found so far` : "Build my wardrobe"}</Link>
        : <SignIn google={googleConfigured} microsoft={microsoftConfigured} composio={composioConfigured()} email={mailer.ready && !member} guest={Boolean(user)} example={!member} />}
      {member && <p className="small">Signed in as {member.email}. <SignOut className="link" /></p>}
    </div>
  );
  return (
    <div className="landing">
      <section className="hero">
        <div className="wide">
          <h1>You already own a great outfit</h1>
          <div>
            <p>DressUp finds everything in your wardrobe, dresses you from it each morning, and tells you the one piece worth adding.</p>
            {failed && <p className="error" role="alert">{failed}</p>}
            {start}
          </div>
        </div>
        <Rail />
      </section>

      <section className="act wide">
        <div>
          <h2>Your wardrobe, catalogued</h2>
          <p>Connect your email and choose some photos. DressUp reads three years of orders, spots what you wear in pictures, and sorts it all by type, color, style and season.</p>
        </div>
        <ul className="orders" aria-label="For example">
          {ORDERS.map(({ shop, line, piece }) => (
            <li key={line}>
              <div><small>{shop}</small><strong>{line}</strong></div>
              <span className="art"><GarmentArt {...named(piece)[0]} /></span>
            </li>
          ))}
        </ul>
      </section>

      <section className="act dressed">
        <div className="wide">
          <h2>Dressed for the day you&apos;re having</h2>
          <p>Every morning, two outfits from your own clothes, picked for the weather and whether it&apos;s a workday or a day off.</p>
          <Hue lines={[
            { says: "I'm Hue. I change with the day, and I'll help you do the same.", sky: "mild" },
            { says: "Snow? I'll tell you to take a hat. I look excellent in one.", sky: "freezing", wears: ["hat"] },
            { says: "I'll remember what you wore, so Monday doesn't look like last Monday.", sky: "warm" },
            { says: "Burgundy sweater? Give me a second.", tint: "#702b3c" },
          ]} />
          <div className="days">
            {DAYS.map(({ sky, day, brief, pieces }, i) => (
              <figure key={day} className={`sky-${sky}`}>
                <figcaption><strong>{day}</strong>{brief}</figcaption>
                <Figure long={i > 0} pieces={named(...pieces).map((s) => ({ id: s.name, warmth: 0, formality: 3, waterproof: false, ...s }))} />
              </figure>
            ))}
          </div>
        </div>
      </section>

      <section className="act wide upgrade">
        <div className="missing"><GarmentArt kind="blazer" color="navy" name="Navy blazer" /></div>
        <div>
          <h2>The next piece, chosen well</h2>
          <p>DressUp tries new pieces against what you own and shows you the few that make the most new outfits, with places to buy them.</p>
          <p className="goes">A navy blazer would work with these five</p>
          <ul>{named("White Oxford shirt", "Grey T-shirt", "Cream cable sweater", "Dark jeans", "Beige chinos").map((s) => <li key={s.name}><GarmentArt {...s} /></li>)}</ul>
        </div>
      </section>

      <section className="closing">
        <div className="wide"><h2>See what you own</h2>{start}</div>
      </section>
    </div>
  );
}
