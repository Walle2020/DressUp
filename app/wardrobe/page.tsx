import { Cutouts } from "@/components/cutouts";
import { Studio } from "@/components/studio";
import Link from "next/link";
import { after } from "next/server";
import { acceptNew, clearSample } from "../actions";
import { ActionButton } from "@/components/client";
import { Dresser } from "@/components/dresser";
import { Hue } from "@/components/hue";
import { Turn } from "@/components/turn";
import { GarmentArt } from "@/components/garment-art";
import { requireUser } from "@/lib/auth";
import { matchShades } from "@/lib/shade";
import { getGarments, getProfile, getWears, uncut, unpictured } from "@/lib/data";
import { canPicture } from "@/lib/env";
import { today } from "@/lib/dates";
import { aboutClothes, aboutOutfit, rotate } from "@/lib/stylist/remarks";
import { looks } from "@/lib/stylist/ideas";
import { weatherFor } from "@/lib/stylist/weather";
import { turnOf } from "@/lib/turn";
import { canTryOn } from "@/lib/zones";
import { bucketsOf, isView, VIEWS, type View } from "@/lib/buckets";
import { doubles, repeats } from "@/lib/doubles";
import { slotOf, type Slot } from "@/lib/wardrobe";

/** What outfits are waiting for, most blocking first. */
function thin(count: (s: Slot) => number): string | null {
  if (count("shoes") === 0) return "You have no everyday shoes here yet, and every outfit needs a pair.";
  if (count("top") + count("dress") === 0) return "You have no tops here yet.";
  if (count("bottom") + count("dress") === 0) return "You have no bottoms here yet.";
  if (count("top") + count("dress") < 4) return "A few more tops would give you real variety.";
  if (count("outer") === 0) return "There is no coat or jacket here for cold days.";
  return null;
}

export default async function Wardrobe({ searchParams }: { searchParams: Promise<{ by?: string | string[] }> }) {
  const user = await requireUser();
  const [garments, wears, profile, query] = await Promise.all([getGarments(user.id), getWears(user.id, "2000-01-01"), getProfile(user.id), searchParams]);
  after(() => matchShades(user.id, garments));
  const again = new Set(repeats(garments).map((r) => r.extra.id));
  const waiting = garments.filter((g) => g.status === "review");
  const fresh = waiting.filter((g) => !g.returnedOn && !again.has(g.id)).length;
  const owned = garments.filter((g) => g.status === "owned");
  const count = (slot: Slot) => owned.filter((g) => g.everyday && slotOf(g) === slot).length;
  const day = today(profile.timezone);
  const wearable = owned.filter(canTryOn);
  // The figure needs something to wear. Without that, or when asked, it is a list.
  const by = isView(query.by) ? query.by : wearable.length ? null : "type";
  const sections = by ? bucketsOf(owned, by) : [];
  const twice = doubles(owned).length;
  const missing = owned.length > 0 ? thin(count) : null;
  const times = new Map<string, number>();
  for (const w of wears) for (const id of w.garmentIds) times.set(id, (times.get(id) ?? 0) + 1);

  // Another outfit for today's weather each time, with something else on top. What was chosen for today is on Today.
  const turn = await turnOf("wardrobe");
  const outfits = by ? [] : looks(wearable, await weatherFor(profile));
  const look = outfits[turn % outfits.length];
  const dressed = look?.pieces.map((p) => p.id) ?? [];

  const shown = by ? null : aboutOutfit(dressed.flatMap((id) => owned.find((g) => g.id === id) ?? []), look?.over);
  const remarks = owned.length ? [...(shown ? [shown] : []), ...rotate(aboutClothes(owned, wears, day, turn), turn), { says: "Tap any part of the person and I'll fetch what you own for it.", sky: "mild" as const }] : [];

  return (
    <div className="wide page">
      <Turn page="wardrobe" turn={turn} />
      <Cutouts items={uncut(garments)} />
      {canPicture(user) && <Studio items={unpictured(garments)} />}
      <div className="heading">
        <h1>Your wardrobe</h1>
        {remarks.length > 0 && <Hue lines={remarks} />}
        <Link className="button" href="/wardrobe/add">Add clothes</Link>
      </div>

      {waiting.length > 0 && (
        <div className="banner">
          <p><strong>{fresh ? `${fresh} new ${fresh === 1 ? "piece" : "pieces"} found.` : "Nothing new in what I found."}</strong>{again.size > 0 && ` ${again.size} you already have ${again.size === 1 ? "is" : "are"} left out.`}</p>
          <div className="row"><ActionButton action={acceptNew}>{fresh ? (fresh === 1 ? "Add it" : `Add all ${fresh}`) : "Clear"}</ActionButton><Link className="link" href="/wardrobe/review">Look first</Link></div>
        </div>
      )}
      {missing && <div className="banner"><p>{missing}</p><Link className="button quiet" href="/wardrobe/basics">Tick your basics</Link></div>}

      {!owned.length && !waiting.length && (
        <div className="empty">
          <h2>Nothing here yet</h2>
          <p>Connect Gmail and your orders appear by themselves. Photos and a tick list fill the gaps.</p>
          <div className="row"><Link className="button" href="/wardrobe/add">Add clothes</Link></div>
        </div>
      )}

      {owned.length > 0 && (
        <nav className="views" aria-label="Sort by">
          <span>{owned.length} {owned.length === 1 ? "piece" : "pieces"}</span>
          {wearable.length > 0 && <Link href="/wardrobe" scroll={false} aria-current={!by ? "true" : undefined}>On a person</Link>}
          {(Object.keys(VIEWS) as View[]).map((v) => <Link key={v} href={`/wardrobe?by=${v}`} scroll={false} aria-current={v === by ? "true" : undefined}>{VIEWS[v]}</Link>)}
        </nav>
      )}

      {!by && <Dresser garments={owned} dressed={dressed} day={day} times={Object.fromEntries(times)} longHair={profile.shopFor === "women"} />}

      {sections.map(({ key, title, items }) => (
        <section key={key} className="section">
          <h2>{title} <small>{items.length}</small></h2>
          <ul className="grid">
            {items.map((g) => (
              <li key={g.id}>
                <Link className="tile" href={`/wardrobe/${g.id}`}>
                  <span className="art"><GarmentArt {...g} decorative /></span>
                  <strong>{g.name}</strong>
                  <small>{[g.brand, times.get(g.id) && `worn ${times.get(g.id)}×`].filter(Boolean).join(", ")}</small>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}

      {twice > 0 && <p className="section"><Link className="link" href="/wardrobe/doubles">{twice === 1 ? "One piece may be" : `${twice} pieces may be`} in here twice</Link></p>}
      {owned.some((g) => g.source === "sample") && (
        <p className="section"><ActionButton className="button quiet" action={clearSample} confirm="Remove all the example clothes? Anything you added stays.">Remove the example clothes</ActionButton></p>
      )}
    </div>
  );
}
