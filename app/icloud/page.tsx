import Link from "next/link";
import { redirect } from "next/navigation";
import { Hue } from "@/components/hue";
import { ICloudStart } from "@/components/mail";
import { currentUser } from "@/lib/auth";
import { missingSetup } from "@/lib/env";

export const metadata = { title: "Start with iCloud" };

/** The way in for someone whose receipts are in iCloud: one password signs them in and reads their orders. */
export default async function ICloud() {
  if (missingSetup().length) redirect("/welcome");
  const user = await currentUser();
  if (user && !user.isAnonymous) redirect("/wardrobe/add");
  return (
    <div className="narrow page">
      <h1>Start with iCloud</h1>
      <Hue lines={[{ says: "One password from Apple, and I'll find the clothes in your receipts.", sky: "mild" }]} />
      <ICloudStart />
      <p className="small"><Link href="/privacy">Privacy</Link></p>
    </div>
  );
}
