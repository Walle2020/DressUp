import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { isGoogleApp } from "@/lib/composio";
import { finishConnection, type Outcome } from "@/lib/connections";

/** Where people land after approving Gmail or Calendar. */
export async function GET(request: Request) {
  const user = await currentUser();
  if (!user || user.isAnonymous) redirect("/welcome");
  const query = new URL(request.url).searchParams;
  const app = query.get("app");
  if (!isGoogleApp(app)) redirect("/you");
  let outcome: Outcome = "failed";
  try {
    if (query.get("status") !== "failed") outcome = await finishConnection(user, app, query.get("connected_account_id"));
  } catch (error) {
    console.error("Connection not finished", error);
  }
  redirect(`${app === "gmail" ? "/wardrobe/add" : "/you"}?google=${outcome}`);
}
