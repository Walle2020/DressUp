import Link from "next/link";
import { Suspense } from "react";
import { ownStaple } from "../actions";
import { ActionButton, ShopLink } from "@/components/client";
import { GarmentArt } from "@/components/garment-art";
import { requireUser } from "@/lib/auth";
import { getGarments, getProfile } from "@/lib/data";
import type { Profile } from "@/lib/db/schema";
import { earnsCommission, findProducts, priceLimits } from "@/lib/shop";
import { findGaps, shopLinks, type Gap } from "@/lib/stylist/gaps";

async function Products({ gap, profile, max, sale }: { gap: Gap; profile: Profile; max?: number; sale: boolean }) {
  const products = await findProducts(gap, profile, { max, sale });
  if (!products?.length) {
    return (
      <p>
        {products ? `Nothing ${sale ? "on sale" : "suitable"} right now${max ? " within that price" : ""}. ` : "Live products are not loading. "}
        Search {shopLinks(gap.name, profile.shopFor).map((s, i) => <span key={s.store}>{i > 0 && ", "}<a href={s.url} target="_blank" rel="noreferrer">{s.store}</a></span>)}
      </p>
    );
  }
  return (
    <ul className="products">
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

export default async function Shop({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requireUser();
  const [profile, garments, query] = await Promise.all([getProfile(user.id), getGarments(user.id), searchParams]);
  const owned = garments.filter((g) => g.status === "owned");
  const gaps = findGaps(owned, profile, 4);
  const byId = new Map(owned.map((g) => [g.id, g]));
  const limits = priceLimits(profile.country);
  const max = limits.find((l) => String(l.max) === query.max)?.max;
  const sale = query.sale === "1";
  const href = (to: { max?: number; sale: boolean }) => {
    const q = new URLSearchParams({ ...(to.max && { max: String(to.max) }), ...(to.sale && { sale: "1" }) });
    return q.size ? `/shop?${q}` : "/shop";
  };

  return (
    <div className="wide page">
      <h1>Worth adding</h1>
      <p className="soft">The few pieces that would do most for the clothes you own, on hot, mild, cool and freezing days, wet and dry. What is listed here depends only on your wardrobe and your style.</p>
      {gaps.length === 0 ? (
        <div className="empty">
          <h2>{owned.length < 4 ? "Add a few more clothes first" : "Nothing you need"}</h2>
          <p>{owned.length < 4 ? "With a handful of tops, bottoms and shoes, DressUp can see what would help." : "Nothing on our list would noticeably improve what you already own."}</p>
          <div className="row"><Link className="button" href="/wardrobe/add">Add clothes</Link></div>
        </div>
      ) : (
        <>
          <nav className="chips" aria-label="Price">
            {limits.length > 0 && <Link href={href({ sale })} scroll={false} aria-current={!max ? "true" : undefined}>Any price</Link>}
            {limits.map((l) => <Link key={l.max} href={href({ max: l.max, sale })} scroll={false} aria-current={max === l.max ? "true" : undefined}>{l.label}</Link>)}
            <Link href={href({ max, sale: !sale })} scroll={false} aria-current={sale ? "true" : undefined}>On sale</Link>
          </nav>
          {earnsCommission && <p className="small">DressUp may earn a commission if you buy through these links. Paid placements are marked “Promoted”.</p>}
        </>
      )}
      {gaps.map((gap) => (
        <section key={gap.name} className="want">
          <header>
            <div>
              <h2>{gap.name}</h2>
              <p className="soft">Makes at least {gap.newOutfits} new {gap.newOutfits === 1 ? "outfit" : "outfits"} with what you own. Helps most on {gap.helps.join(" and ")}.</p>
              <ActionButton className="link" action={ownStaple.bind(null, gap.name)}>I already own one</ActionButton>
            </div>
            <div className="with">
              <span>Wear it with your</span>
              {gap.wearWith.flatMap((id) => byId.get(id) ?? []).map((g) => <Link key={g.id} href={`/wardrobe/${g.id}`} title={g.name}><GarmentArt {...g} /></Link>)}
            </div>
          </header>
          <Suspense key={`${max}-${sale}`} fallback={<Waiting />}><Products gap={gap} profile={profile} max={max} sale={sale} /></Suspense>
        </section>
      ))}
    </div>
  );
}
