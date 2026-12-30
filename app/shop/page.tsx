import Link from "next/link";
import { Suspense } from "react";
import { ownStaple, setShopFor } from "../actions";
import { ActionButton } from "@/components/client";
import { GarmentArt } from "@/components/garment-art";
import { Products } from "@/components/products";
import { Turn } from "@/components/turn";
import { Working } from "@/components/working";
import { ShopPicker } from "@/components/shop-picker";
import { requireUser } from "@/lib/auth";
import { getGarments, getProfile } from "@/lib/data";
import { canUseAi } from "@/lib/env";
import { getToKnow } from "@/lib/profile-guess";
import { earnsCommission, kindsFor, SEARCH_FOR } from "@/lib/shop";
import { ideas } from "@/lib/stylist/ideas";
import { gapsOn } from "@/lib/stylist/gaps";
import { weatherFor } from "@/lib/stylist/weather";
import { turnOf } from "@/lib/turn";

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

  const turn = await turnOf("shop");
  const { gaps, round } = gapsOn(turn, owned, profile);
  const byId = new Map(owned.map((g) => [g.id, g]));
  const kinds = kindsFor(profile.shopFor);
  const want = kinds.find((k) => k === query.want) ?? null;
  const wearable = owned.filter((g) => g.everyday);
  const outfits = ideas(wearable, await weatherFor(profile));
  const dressed = (outfits[turn % outfits.length]?.pieces ?? []).flatMap((p) => byId.get(p.id) ?? []);

  return (
    <div className="wide page">
      <Turn page="shop" turn={turn} />
      <h1>What do you feel like shopping for?</h1>
      {whose}
      {profile.guessed.shopFor && <p className="small">Showing {WHOSE[profile.shopFor].toLowerCase()} clothes, going by what you own.</p>}
      {earnsCommission && <p className="small">DressUp may earn a commission if you buy through these links. Paid placements are marked “Promoted”.</p>}
      <ShopPicker key={profile.shopFor} worn={dressed} kinds={kinds} want={want} longHair={profile.shopFor === "women"}>
        {want && <Suspense key={want} fallback={<Waiting hue />}><Products gap={{ name: SEARCH_FOR[want]!, kind: want }} profile={profile} checker={checker} limit={8} round={turn} /></Suspense>}
      </ShopPicker>

      <section className="section">
        <h2>Worth adding</h2>
        {gaps.length === 0 ? (
          <div className="empty">
            <h3>{owned.length < 4 ? "Add a few more clothes first" : "Nothing you need"}</h3>
            <p>{owned.length < 4 ? "With a handful of tops, bottoms and shoes, DressUp can see what would help." : "Nothing on our list would noticeably improve what you already own."}</p>
            <div className="row"><Link className="button" href="/wardrobe/add">Add clothes</Link></div>
          </div>
        ) : <p className="soft">Pieces that would make new outfits with what you own. Refresh the page for others.</p>}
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
            <Suspense key={profile.shopFor} fallback={<Waiting hue={!want && i === 0} />}><Products gap={gap} profile={profile} checker={checker} round={round} /></Suspense>
          </section>
        ))}
      </section>
    </div>
  );
}
