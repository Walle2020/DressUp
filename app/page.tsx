import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { justLooking } from "@/lib/data";

/** The front door: the landing page for visitors, today's outfits for everyone else. */
export default async function Home() {
  const user = await currentUser();
  redirect(!user || (await justLooking(user)) ? "/welcome" : "/today");
}
