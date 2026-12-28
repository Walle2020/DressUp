import Link from "next/link";
import { clearSample } from "../actions";
import { ActionButton } from "@/components/client";
import { GarmentArt } from "@/components/garment-art";
import { requireUser } from "@/lib/auth";
import { getGarments, getWears } from "@/lib/data";
import { bucketsOf, isView, kindsOf, VIEWS, type View } from "@/lib/buckets";
import { slotOf, type Slot } from "@/lib/wardrobe";

/** What outfits are waiting for, most blocking first. */
function thin(count: (s: Slot) => number): string | null {
  if (count("shoes") === 0) return "You have no shoes here yet, and every outfit needs a pair.";
  if (count("top") + count("dress") === 0) return "You have no tops here yet.";
  if (count("bottom") + count("dress") === 0) return "You have no bottoms here yet.";
  if (count("top") + count("dress") < 4) return "A few more tops would give you real variety.";
  if (count("outer") === 0) return "There is no coat or jacket here for cold days.";
  return null;
}

export default async function Wardrobe({ searchParams }: { searchParams: Promise<{ by?: string | string[]; show?: string | string[] }> }) {
  const user = await requireUser();
  const [garments, wears, query] = await Promise.all([getGarments(user.id), getWears(user.id, "2000-01-01"), searchParams]);
  const waiting = garments.filter((g) => g.status === "review").length;
  const owned = garments.filter((g) => g.status === "owned");
  const count = (slot: Slot) => owned.filter((g) => slotOf(g) === slot).length;
  const by = isView(query.by) ? query.by : "type";
  const buckets = bucketsOf(owned, by);
  const chosen = buckets.find((b) => b.key === query.show);
  // Inside one group there is room to split further: T-shirts apart from polos, or navy tops apart from navy shoes.
  const sections = !chosen ? buckets : by === "type" ? kindsOf(chosen.items) : bucketsOf(chosen.items, "type");
  const href = (view: View, show?: string) => {
    const q = new URLSearchParams({ ...(view !== "type" && { by: view }), ...(show && { show }) });
    return q.size ? `/wardrobe?${q}` : "/wardrobe";
  };
  const missing = owned.length > 0 ? thin(count) : null;
  const times = new Map<string, number>();
  for (const w of wears) for (const id of w.garmentIds) times.set(id, (times.get(id) ?? 0) + 1);

  return (
    <div className="wide page">
      <div className="heading">
        <h1>Your wardrobe</h1>
        <Link className="button" href="/wardrobe/add">Add clothes</Link>
      </div>

      {waiting > 0 && <div className="banner"><p><strong>{waiting} {waiting === 1 ? "item is" : "items are"} waiting for you.</strong> Outfits use only what you confirm.</p><Link className="button" href="/wardrobe/review">Review</Link></div>}
      {missing && <div className="banner"><p>{missing}</p><Link className="button quiet" href="/wardrobe/basics">Tick your basics</Link></div>}

      {!owned.length && !waiting && (
        <div className="empty">
          <h2>Nothing here yet</h2>
          <p>Connect Gmail and your orders appear by themselves. Photos and a tick list fill the gaps.</p>
          <div className="row"><Link className="button" href="/wardrobe/add">Add clothes</Link></div>
        </div>
      )}

      {owned.length > 0 && (
        <>
          <nav className="views" aria-label="Sort by">
            <span>Sort by</span>
            {(Object.keys(VIEWS) as View[]).map((v) => <Link key={v} href={href(v)} scroll={false} aria-current={v === by ? "true" : undefined}>{VIEWS[v]}</Link>)}
          </nav>
          {buckets.length > 1 && (
            <nav className="chips" aria-label="Show">
              <Link href={href(by)} scroll={false} aria-current={!chosen ? "true" : undefined}>All {owned.length}</Link>
              {buckets.map((b) => <Link key={b.key} href={href(by, b.key)} scroll={false} aria-current={chosen === b ? "true" : undefined}>{b.title} {b.items.length}</Link>)}
            </nav>
          )}
        </>
      )}

      {sections.map(({ key, title, items }) => (
        <section key={key} className="section">
          <h2>{title}</h2>
          <ul className="grid">
            {items.map((g) => (
              <li key={g.id}>
                <Link className="tile" href={`/wardrobe/${g.id}`}>
                  <span className="art"><GarmentArt {...g} name="" /></span>
                  <strong>{g.name}</strong>
                  <small>{[g.brand, times.get(g.id) && `worn ${times.get(g.id)}×`].filter(Boolean).join(", ")}</small>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}

      {owned.some((g) => g.source === "sample") && (
        <p className="section"><ActionButton className="button quiet" action={clearSample} confirm="Remove all the sample clothes? Anything you added stays.">Remove the sample clothes</ActionButton></p>
      )}
    </div>
  );
}
