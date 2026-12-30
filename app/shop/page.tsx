import Link from "next/link";
import { Suspense } from "react";
import { ownStaple, setShopFor } from "../actions";
import { ActionButton, ShopLink } from "@/components/client";
import { GarmentArt } from "@/components/garment-art";
import { Working } from "@/components/working";
import { ShopPicker } from "@/components/shop-picker";
import { requireUser } from "@/lib/auth";
import { getGarments, getProfile, getWears } from "@/lib/data";
import type { Profile } from "@/lib/db/schema";
import { today } from "@/lib/dates";
import { canUseAi } from "@/lib/env";
import { getToKnow } from "@/lib/profile-guess";
import { earnsCommission, findProducts, kindsFor, SEARCH_FOR } from "@/lib/shop";
import { sensible } from "@/lib/shop-check";
import { slotOf, type Color, type Kind } from "@/lib/wardrobe";
import { suggest } from "@/lib/stylist/engine";
import { gapsOn, shopLinks } from "@/lib/stylist/gaps";

/** `checker` is whose allowance pays for the common-sense check. Guests have none. */
async function Products({ gap, profile, checker, limit }: { gap: { name: string; kind: Kind; color?: Color }; profile: Profile; checker: string | null; limit?: number }) {
  const products = await findProducts(gap, profile, { limit, ...(checker && { check: (found) => sensible(checker, gap.name, profile.shopFor, found) }) });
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

const Waiting = ({ hue }: { hue?: boolean }) => (
  <>
    {hue && <Working job="shop" seed={Math.random()} />}
    <ul className="products waiting" aria-label="Loading products">
      {[0, 1, 2, 3].map((i) => <li key={i} className="tile"><span className="art" /></li>)}
    </ul>
  </>
);

const WHOSE = { women: "Women's", men: "Men's", all: "Both" } as const;

export default async function Shop({ searchParams }: { searchParams: Promise<{ want?: string | string[] }> }) {
  const user = await requireUser();
  const [saved, garments, query] = await Promise.all([getProfile(user.id), getGarments(user.id), searchParams]);
  const owned = garments.filter((g) => g.status === "owned");
  const checker = canUseAi(user) ? user.id : null;
  const profile = await getToKnow(user, saved, owned);
  // Showing everyone everything is worse than one question.
  const unsure = !profile.told.includes("shopFor") && !profile.guessed.shopFor;
  const whose = (
    <div className="chips" role="group" aria-label="Which clothes to show">
      {(Object.keys(WHOSE) as (keyof typeof WHOSE)[]).map((w) => <ActionButton key={w} className={profile.shopFor === w && !unsure ? "on" : ""} action={setShopFor.bind(null, w)}>{WHOSE[w]}</ActionButton>)}
    </div>
  );
  if (unsure) {
    return (
      <div className="wide page">
        <h1>Which clothes do you wear?</h1>
        <p className="lead">Your wardrobe doesn&apos;t show it yet, and Shop needs to know.</p>
        {whose}
      </div>
    );
  }

  const day = today(profile.timezone);
  const gaps = gapsOn(day, owned, profile);
  const byId = new Map(owned.map((g) => [g.id, g]));
  const kinds = kindsFor(profile.shopFor);
  const want = kinds.find((k) => k === query.want) ?? null;
  const wearable = owned.filter((g) => g.everyday);
  const worn = (await getWears(user.id, day)).find((w) => w.day === day)?.garmentIds
    ?? suggest(wearable, { tempC: 5, rain: false, formality: 3 })[0]?.pieces.map((p) => p.id) ?? [];
  const dressed = worn.flatMap((id) => byId.get(id) ?? []);

  return (
    <div className="wide page">
      <h1>What do you feel like shopping for?</h1>
      {whose}
      {profile.guessed.shopFor && <p className="small">Showing {WHOSE[profile.shopFor].toLowerCase()} clothes, going by what you own.</p>}
      {earnsCommission && <p className="small">DressUp may earn a commission if you buy through these links. Paid placements are marked “Promoted”.</p>}
      <ShopPicker key={profile.shopFor} worn={dressed} kinds={kinds} want={want} longHair={profile.shopFor === "women"}>
        {want && <Suspense key={want} fallback={<Waiting hue />}><Products gap={{ name: SEARCH_FOR[want]!, kind: want }} profile={profile} checker={checker} limit={8} /></Suspense>}
      </ShopPicker>

      <section className="section">
        <h2>Worth adding today</h2>
        {gaps.length === 0 ? (
          <div className="empty">
            <h3>{owned.length < 4 ? "Add a few more clothes first" : "Nothing you need"}</h3>
            <p>{owned.length < 4 ? "With a handful of tops, bottoms and shoes, DressUp can see what would help." : "Nothing on our list would noticeably improve what you already own."}</p>
            <div className="row"><Link className="button" href="/wardrobe/add">Add clothes</Link></div>
          </div>
        ) : <p className="soft">Pieces that would make new outfits with what you own. Different ones every day.</p>}
        {gaps.map((gap, i) => (
          <section key={gap.name} className="want">
            <header>
              <div>
                <h3>{gap.name}</h3>
                <p className="soft">Makes at least {gap.newOutfits} new {gap.newOutfits === 1 ? "outfit" : "outfits"} with what you own.</p>
                <ActionButton className="link" action={ownStaple.bind(null, gap.name)}>I already own one</ActionButton>
              </div>
              <div className="with">
                <span>Wear it with your</span>
                {gap.wearWith.flatMap((id) => byId.get(id) ?? []).map((g) => <Link key={g.id} href={`/wardrobe/${g.id}`} title={g.name}><GarmentArt {...g} /></Link>)}
              </div>
            </header>
            <Suspense key={profile.shopFor} fallback={<Waiting hue={!want && i === 0} />}><Products gap={gap} profile={profile} checker={checker} /></Suspense>
          </section>
        ))}
      </section>
    </div>
  );
}
