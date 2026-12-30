import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { hasWardrobe } from "@/lib/data";

/** The front door: today's outfits for anyone with a wardrobe, the landing page for everyone else. */
export default async function Home() {
  const user = await currentUser();
  redirect(user && (await hasWardrobe(user.id)) ? "/today" : "/welcome");
}
