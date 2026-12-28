import { redirect } from "next/navigation";
import { finishReview } from "../../actions";
import { PickForm } from "@/components/client";
import { GarmentArt } from "@/components/garment-art";
import { requireUser } from "@/lib/auth";
import { getGarments } from "@/lib/data";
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
      <h1>Which of these do you still have?</h1>
      <p className="soft">
        Untick gifts, returns and anything you no longer wear.
        {returns > 0 && ` ${returns === 1 ? "One has" : `${returns} have`} a return email, so ${returns === 1 ? "it is" : "they are"} already unticked.`}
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
                <span className="art"><GarmentArt {...g} name="" /></span>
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
