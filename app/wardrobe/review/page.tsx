import { redirect } from "next/navigation";
import { finishReview } from "../../actions";
import { PickForm } from "@/components/client";
import { Cutouts } from "@/components/cutouts";
import { GarmentArt } from "@/components/garment-art";
import { requireUser } from "@/lib/auth";
import { getGarments, uncut } from "@/lib/data";
import { bucketsOf } from "@/lib/buckets";
import { format } from "@/lib/dates";

export default async function Review() {
  const user = await requireUser();
  const waiting = (await getGarments(user.id)).filter((g) => g.status === "review");
  if (!waiting.length) redirect("/wardrobe");
  const back = waiting.filter((g) => g.returnedOn);
  const returns = back.length;
  const groups = [...(returns ? [{ key: "back", title: "Probably sent back", items: back }] : []), ...bucketsOf(waiting.filter((g) => !g.returnedOn), "type")];
  const on = (day: string) => format(day, { day: "numeric", month: "short", year: "numeric" });
  return (
    <div className="wide page">
      <Cutouts items={uncut(waiting)} />
      <h1>Here&apos;s your wardrobe</h1>
      <p className="lead">
        {waiting.length} {waiting.length === 1 ? "piece" : "pieces"}, sorted by type. Tap anything that isn&apos;t yours any more to leave it out.
        {returns > 0 && ` ${returns === 1 ? "One looks" : `${returns} look`} returned, so ${returns === 1 ? "it is" : "they are"} already left out.`}
      </p>
      <PickForm action={finishReview} field="keep" kind="review">
        {groups.map(({ key, title, items }) => (
          <section key={key} className="section">
            <h2>{title}</h2>
            <ul className="grid">
          {items.map((g) => (
            <li key={g.id}>
              <label className="tile pick">
                <input type="hidden" name="shown" value={g.id} />
                <input type="checkbox" name="keep" value={g.id} defaultChecked={!g.returnedOn} />
                <span className="art"><GarmentArt {...g} decorative /></span>
                <strong>{g.name}</strong>
                <small>{[g.brand, g.purchasedOn && `bought ${on(g.purchasedOn)}`, g.seen > 1 && `in ${g.seen} photos`].filter(Boolean).join(", ")}</small>
                {g.returnedOn && <small className="warn">Return email on {on(g.returnedOn)}</small>}
              </label>
            </li>
          ))}
            </ul>
          </section>
        ))}
      </PickForm>
    </div>
  );
}
