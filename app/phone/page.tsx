import { redirect } from "next/navigation";
import { Hue } from "@/components/hue";
import { SignInWays } from "@/components/sign-in";
import { currentUser } from "@/lib/auth";
import { composioConfigured } from "@/lib/composio";
import { googleConfigured, mailer } from "@/lib/env";

export const metadata = { title: "Add photos from your phone" };

/** Where the code on a computer screen leads. */
export default async function Phone() {
  const user = await currentUser();
  if (user && !user.isAnonymous) redirect("/wardrobe/add?from=phone#photos");
  return (
    <div className="narrow page">
      <h1>Add photos from this phone</h1>
      <Hue lines={[{ says: "Sign in here and I'll put everything in the same wardrobe.", sky: "mild" }]} />
      <p className="lead">Use the same account as on your computer.</p>
      <SignInWays google={googleConfigured} composio={composioConfigured()} email={mailer.ready} label={googleConfigured ? "Sign in with Google" : "Sign in"} />
    </div>
  );
}
