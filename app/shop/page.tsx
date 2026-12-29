import Link from "next/link";
import { Suspense } from "react";
import { ownStaple, setShopFor } from "../actions";
import { ActionButton, ShopLink } from "@/components/client";
import { GarmentArt } from "@/components/garment-art";
import { requireUser } from "@/lib/auth";
import { getGarments, getProfile } from "@/lib/data";
import type { Profile } from "@/lib/db/schema";
import { earnsCommission, findProducts } from "@/lib/shop";
import { slotOf } from "@/lib/wardrobe";
import { findGaps, shopLinks, type Gap } from "@/lib/stylist/gaps";

async function Products({ gap, profile }: { gap: Gap; profile: Profile }) {
  const products = await findProducts(gap, profile);
  if (!products?.length) {
    return (
      <p>
        {products ? "Nothing suitable right now. " : "Live products are not loading. "}
        Search {shopLinks(gap.name, profile.shopFor).map((s, i) => <span key={s.store}>{i > 0 && ", "}<a href={s.url} target="_blank" rel="noreferrer">{s.store}</a></span>)}
      </p>
    );
  }
  return (
    <ul className={slotOf(gap) === "shoes" ? "products whole" : "products"}>
      {products.map((p) => (
        <li key={p.id}>
          <ShopLink href={p.url} kind={gap.kind} shop={p.shop} promoted={p.promoted}>
            {/* Shop images must come from the shop's own address. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <span className="art"><img src={p.image} alt="" loading="lazy" />{p.promoted && <span className="promoted">Promoted</span>}</span>
            <strong>{p.title}</strong>
            <small>{p.shop}{`, rated ${p.rating.toFixed(1)} by ${p.reviews.toLocaleString("en")}`}</small>
            <span>{p.price}{p.was && <s>{p.was}</s>}</span>
          </ShopLink>
        </li>
      ))}
    </ul>
  );
}

const Waiting = () => (
  <ul className="products waiting" aria-label="Loading products">
    {[0, 1, 2, 3].map((i) => <li key={i} className="tile"><span className="art" /></li>)}
  </ul>
);

const WHOSE = { women: "Women's", men: "Men's", all: "Both" } as const;

export default async function Shop() {
  const user = await requireUser();
  const [profile, garments] = await Promise.all([getProfile(user.id), getGarments(user.id)]);
  const owned = garments.filter((g) => g.status === "owned");
  const gaps = findGaps(owned, profile, 3);
  const byId = new Map(owned.map((g) => [g.id, g]));

  return (
    <div className="wide page">
      <h1>Worth adding</h1>
      <p className="lead">The few pieces that would make the most new outfits with what you own.</p>
      {gaps.length === 0 ? (
        <div className="empty">
          <h2>{owned.length < 4 ? "Add a few more clothes first" : "Nothing you need"}</h2>
          <p>{owned.length < 4 ? "With a handful of tops, bottoms and shoes, DressUp can see what would help." : "Nothing on our list would noticeably improve what you already own."}</p>
          <div className="row"><Link className="button" href="/wardrobe/add">Add clothes</Link></div>
        </div>
      ) : (
        <>
          <div className="chips" role="group" aria-label="Which clothes to show">
            {(Object.keys(WHOSE) as (keyof typeof WHOSE)[]).map((w) => <ActionButton key={w} className={profile.shopFor === w ? "on" : ""} action={setShopFor.bind(null, w)}>{WHOSE[w]}</ActionButton>)}
          </div>
          {earnsCommission && <p className="small">DressUp may earn a commission if you buy through these links. Paid placements are marked “Promoted”.</p>}
        </>
      )}
      {gaps.map((gap) => (
        <section key={gap.name} className="want">
          <header>
            <div>
              <h2>{gap.name}</h2>
              <p className="soft">Makes at least {gap.newOutfits} new {gap.newOutfits === 1 ? "outfit" : "outfits"} with what you own.</p>
              <ActionButton className="link" action={ownStaple.bind(null, gap.name)}>I already own one</ActionButton>
            </div>
            <div className="with">
              <span>Wear it with your</span>
              {gap.wearWith.flatMap((id) => byId.get(id) ?? []).map((g) => <Link key={g.id} href={`/wardrobe/${g.id}`} title={g.name}><GarmentArt {...g} /></Link>)}
            </div>
          </header>
          <Suspense key={profile.shopFor} fallback={<Waiting />}><Products gap={gap} profile={profile} /></Suspense>
        </section>
      ))}
    </div>
  );
}
