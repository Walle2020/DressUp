import { redirect } from "next/navigation";
import { GoogleButton } from "@/components/client";
import { Hue } from "@/components/hue";
import { currentUser } from "@/lib/auth";
import { composioConfigured } from "@/lib/composio";

export const metadata = { title: "Add photos from your phone" };

/** Where the code on a computer screen leads. */
export default async function Phone() {
  const user = await currentUser();
  if (user && !user.isAnonymous) redirect("/wardrobe/add?from=phone#photos");
  return (
    <div className="narrow page">
      <h1>Add photos from this phone</h1>
      <Hue lines={[{ says: "Sign in here and I'll put everything in the same wardrobe.", sky: "mild" }]} />
      <p className="lead">Use the same Google account as on your computer.</p>
      <GoogleButton mode="sign-in" composio={composioConfigured()}>Sign in with Google</GoogleButton>
    </div>
  );
}
