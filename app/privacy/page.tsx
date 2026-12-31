import type { Metadata } from "next";
import Link from "next/link";
import { composioConfigured } from "@/lib/composio";
import { mailer, microsoftConfigured, picturesOn } from "@/lib/env";

export const metadata: Metadata = { title: "Privacy at DressUp" };

/** Describes what the code does. Change it whenever what is read, kept or sent changes. */
export default function Privacy() {
  const composio = composioConfigured();
  return (
    <div className="narrow page">
      <h1>Privacy</h1>
      <p className="soft">What DressUp reads, what it keeps and who else is involved.</p>
      <section className="section">
        <h2>What DressUp reads</h2>
        <p><strong>Your sign-in.</strong> With Google, your name, email address and picture. {mailer.ready && "With an emailed code, only your email address."} With iCloud, only your email address.{microsoftConfigured && " With Microsoft, your name and email address."}</p>
        <p><strong>Gmail, if you allow it.</strong> DressUp searches for order, receipt and return emails that mention clothes, and reads those. It never sends, changes or deletes mail.</p>
        {microsoftConfigured && <p><strong>Hotmail or Outlook, if you allow it.</strong> DressUp looks through the subjects of the last three years for orders and returns, and opens those. It never sends, changes or deletes mail.</p>}
        <p><strong>iCloud Mail, if you scan it.</strong> DressUp looks through the subjects of the last three years for orders and returns, and opens those. It does this once, with a password you make for it, which is never saved.</p>
        <p><strong>Calendar, if you connect it.</strong> The titles, times and your replies for events on the day you are viewing, to match outfits to your plans. Events are held in memory for a few minutes and never saved.</p>
        <p><strong>Photos you choose.</strong> DressUp looks for clothes in them. It does not recognise faces.</p>
      </section>
      <section className="section">
        <h2>What it keeps</h2>
        <p>Your account details, {!composio && "your permission to read Gmail and Calendar in encrypted form, "}{microsoftConfigured && "your permission to read Hotmail or Outlook in encrypted form, "}the answers you give under You, your clothes with small pictures of them, {picturesOn() && "the pictures made of your outfits, "}the outfits you choose or turn down, and which kinds of shop links you open. It also keeps a list of email reference numbers, so the same email is not read twice, and the network address and browser type of each sign-in, for security.</p>
        <p>The emails and the full photos are not kept.</p>
      </section>
      <section className="section">
        <h2>Who else is involved</h2>
        {composio && <p><strong>Composio</strong> holds your permission for Gmail and Calendar, and passes on what DressUp asks Google for.</p>}
        <p><strong>Anthropic</strong> provides the AI that reads the matching emails and the photos you choose. It also checks that each day's outfits make sense, from the names of your clothes, the weather and whether it is a workday. It does not see your calendar. It also guesses your style, usual spend, dress level for work and whether you wear men's or women's clothes, from the clothes alone, and checks that the products in Shop make sense. You can change every guess under You.</p>
        <p><strong>Meta&apos;s image AI</strong>, reached through Vercel, makes a picture of each piece of clothing that has no photo to show. It gets the name, type and color, a short description, and the shop&apos;s own product picture if there is one. The description is written by Anthropic&apos;s AI from your photo. Meta does not get your name or any photo of yours.</p>
        {picturesOn() && <p><strong>The same AI</strong> also makes the realistic pictures of your outfits. It gets the names and colors of the clothes, shops' own product pictures of them, and whether you wear men's or women's clothes. It does not get your name or any photo of yours, and the person shown is made up.</p>}
        {mailer.ready && <p><strong>Resend</strong> sends the sign-in codes, so it gets your email address if you ask for one.</p>}
        <p><strong>Vercel and Neon</strong> run the site and its database.</p>
        <p><strong>Open-Meteo</strong> gets the location of your city, for the forecast.</p>
        <p><strong>Shopify</strong> gets the kind of garment, department, country and price range being searched for, but not who is asking. Shops see your visit when you open a link, and DressUp may earn a commission if you buy.</p>
        <p>DressUp does not pass your information to anyone else.</p>
      </section>
      <section className="section">
        <h2>Your choices</h2>
        <p>Under <Link href="/you">You</Link>, you can {composio ? "disconnect Gmail or Calendar" : "stop DressUp checking your email"}, or delete your account and everything in it. You can also withdraw its access to Gmail and Calendar in your <a href="https://myaccount.google.com/connections" rel="noopener">Google account</a>.{microsoftConfigured && <> For Hotmail or Outlook, that is in your <a href="https://account.live.com/consent/Manage" rel="noopener">Microsoft account</a>.</>}</p>
      </section>
    </div>
  );
}
