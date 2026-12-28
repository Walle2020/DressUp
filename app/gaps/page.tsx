import Link from "next/link";
import { GarmentArt } from "@/components/garment-art";
import { requireUser } from "@/lib/auth";
import { getGarments, getProfile } from "@/lib/data";
import { findGaps, shopLinks } from "@/lib/stylist/gaps";

export default async function Gaps() {
  const user = await requireUser();
  const [profile, garments] = await Promise.all([getProfile(user.id), getGarments(user.id)]);
  const owned = garments.filter((g) => g.status === "owned");
  const gaps = findGaps(owned, profile.workFormality, profile.shopFor);
  return (
    <>
      <h1>What your wardrobe is missing</h1>
      <p>Each piece was tried against the clothes you own, on hot, mild, cool and freezing days, wet and dry. The ones that improve your outfits most come first.</p>
      {gaps.length === 0 && (
        <div className="empty">
          <h2>{owned.length < 4 ? "Add a few more clothes first" : "No clear gaps"}</h2>
          <p>{owned.length < 4 ? "With a handful of tops, bottoms and shoes, DressUp can see what would help." : "Nothing on our list would noticeably improve what you already own."}</p>
          <div className="row"><Link className="button" href="/wardrobe/add">Add clothes</Link></div>
        </div>
      )}
      <ol className="gaps">
        {gaps.map((g) => (
          <li key={g.name}>
            <GarmentArt kind={g.kind} color={g.color} name={g.name} />
            <div>
              <h2>{g.name}</h2>
              <p>Makes {g.newOutfits} new {g.newOutfits === 1 ? "outfit" : "outfits"} with what you own. Helps most on {g.helps.join(" and ")}.</p>
              <p className="shops">Search {shopLinks(g.name, profile.shopFor).map((s) => <a key={s.store} href={s.url} target="_blank" rel="noreferrer">{s.store}</a>)}</p>
            </div>
          </li>
        ))}
      </ol>
    </>
  );
}
