import Link from "next/link";
import { clearSample } from "../actions";
import { ActionButton } from "@/components/client";
import { GarmentArt } from "@/components/garment-art";
import { requireUser } from "@/lib/auth";
import { getGarments, getWears } from "@/lib/data";
import { slotOf, type Slot } from "@/lib/wardrobe";

const SECTIONS: [Slot, string][] = [
  ["top", "Tops"], ["dress", "Dresses"], ["layer", "Layers"], ["bottom", "Bottoms"],
  ["outer", "Coats and jackets"], ["shoes", "Shoes"], ["accessory", "Accessories"], ["special", "Swim, snow and slippers"],
];

/** What outfits are waiting for, most blocking first. */
function thin(count: (s: Slot) => number): string | null {
  if (count("shoes") === 0) return "You have no shoes here yet, and every outfit needs a pair.";
  if (count("top") + count("dress") === 0) return "You have no tops here yet.";
  if (count("bottom") + count("dress") === 0) return "You have no bottoms here yet.";
  if (count("top") + count("dress") < 4) return "A few more tops would give you real variety.";
  if (count("outer") === 0) return "There is no coat or jacket here for cold days.";
  return null;
}

export default async function Wardrobe({ searchParams }: { searchParams: Promise<{ show?: string | string[] }> }) {
  const user = await requireUser();
  const [garments, wears, { show }] = await Promise.all([getGarments(user.id), getWears(user.id, "2000-01-01"), searchParams]);
  const waiting = garments.filter((g) => g.status === "review").length;
  const owned = garments.filter((g) => g.status === "owned");
  const count = (slot: Slot) => owned.filter((g) => slotOf(g) === slot).length;
  const sections = SECTIONS.filter(([slot]) => count(slot) > 0);
  const chosen = sections.find(([slot]) => slot === show)?.[0];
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
          <p>Photos of you are the quickest way in. Your order emails and a tick list fill the gaps.</p>
          <div className="row"><Link className="button" href="/wardrobe/add">Add clothes</Link></div>
        </div>
      )}

      {sections.length > 1 && (
        <nav className="chips" aria-label="Filter">
          <Link href="/wardrobe" aria-current={!chosen ? "true" : undefined}>All {owned.length}</Link>
          {sections.map(([slot, title]) => <Link key={slot} href={`/wardrobe?show=${slot}`} aria-current={chosen === slot ? "true" : undefined}>{title} {count(slot)}</Link>)}
        </nav>
      )}

      {sections.filter(([slot]) => !chosen || slot === chosen).map(([slot, title]) => (
        <section key={slot} className="section">
          <h2>{title}</h2>
          <ul className="grid">
            {owned.filter((g) => slotOf(g) === slot).map((g) => (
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
