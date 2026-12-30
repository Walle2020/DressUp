import { redirect } from "next/navigation";
import { Double } from "@/components/double";
import { Hue } from "@/components/hue";
import { requireUser } from "@/lib/auth";
import { getGarments } from "@/lib/data";
import { doubles } from "@/lib/doubles";

export const metadata = { title: "Possible doubles" };

export default async function Doubles() {
  const user = await requireUser();
  const doubts = doubles((await getGarments(user.id)).filter((g) => g.status === "owned"));
  if (!doubts.length) redirect("/wardrobe");
  return (
    <div className="wide page">
      <div className="meet">
        <h1>In here twice?</h1>
        <Hue lines={[{ says: "These look alike to me. You'd know better.", sky: "mild" }]} />
      </div>
      <Double key={doubts[0].piece.id} {...doubts[0]} left={doubts.length} />
    </div>
  );
}
