import { redirect } from "next/navigation";
import { finishReview } from "../../actions";
import { PickForm } from "@/components/client";
import { Cutouts } from "@/components/cutouts";
import { GarmentArt } from "@/components/garment-art";
import { requireUser } from "@/lib/auth";
import { getGarments, uncut } from "@/lib/data";
import { bucketsOf } from "@/lib/buckets";
import { format } from "@/lib/dates";
import { repeats } from "@/lib/doubles";
import { Hue } from "@/components/hue";
import { spoken } from "@/lib/stylist/remarks";
import { COLORS } from "@/lib/wardrobe";

export default async function Review() {
  const user = await requireUser();
  const all = await getGarments(user.id);
  const waiting = all.filter((g) => g.status === "review");
  if (!waiting.length) redirect("/wardrobe");
  const again = new Map(repeats(all).map((r) => [r.extra.id, r.match]));
  const fresh = waiting.filter((g) => !g.returnedOn && !again.has(g.id));
  const back = waiting.filter((g) => g.returnedOn);
  const star = fresh[0] ?? waiting[0];
  const on = (day: string) => format(day, { day: "numeric", month: "short", year: "numeric" });
  const tile = (g: (typeof all)[number]) => {
    const match = again.get(g.id);
    return (
      <li key={g.id}>
        <label className="tile pick">
          <input type="hidden" name="shown" value={g.id} />
          <input type="checkbox" name="keep" value={g.id} defaultChecked={!g.returnedOn && !match} />
          <span className="art"><GarmentArt {...g} decorative /></span>
          <strong>{g.name}</strong>
          <small>{match ? `Same as ${match.name}${match.brand ? `, ${match.brand}` : ""}` : [g.brand, g.purchasedOn && `bought ${on(g.purchasedOn)}`, g.seen > 1 && `in ${g.seen} photos`].filter(Boolean).join(", ")}</small>
          {g.returnedOn && <small className="warn">Return email on {on(g.returnedOn)}</small>}
        </label>
      </li>
    );
  };
  const aside = (title: string, items: typeof all) => items.length > 0 && (
    <details className="aside"><summary>{title}</summary><p>Left out. Tick any you do want.</p><ul className="grid">{items.map(tile)}</ul></details>
  );
  return (
    <div className="wide page">
      <Cutouts items={uncut(waiting)} />
      <div className="meet">
        <div>
          <h1>{fresh.length ? `${fresh.length} new ${fresh.length === 1 ? "piece" : "pieces"}` : "Nothing new this time"}</h1>
          {fresh.length > 0 && <p className="lead">Tap anything that isn&apos;t yours, then save.</p>}
        </div>
        <Hue lines={[
          again.size ? { says: `You already have ${again.size} of what I found, so I left ${again.size === 1 ? "it" : "them"} out.`, sky: "mild" } : { says: "Have a look through. You know your clothes better than I do.", sky: "mild" },
          ...(fresh.length ? [{ says: `I like your ${spoken(star)}. Good choice.`, tint: star.hex ?? COLORS[star.color].hex }] : []),
        ]} />
      </div>
      <PickForm action={finishReview} field="keep" kind="review">
        {bucketsOf(fresh, "type").map(({ key, title, items }) => (
          <section key={key} className="section"><h2>{title}</h2><ul className="grid">{items.map(tile)}</ul></section>
        ))}
        <div className="section">
          {aside(`${again.size} you already have`, waiting.filter((g) => again.has(g.id)))}
          {aside(`${back.length} you probably sent back`, back)}
        </div>
      </PickForm>
    </div>
  );
}
