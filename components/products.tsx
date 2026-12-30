import { ShopLink } from "@/components/client";
import type { Profile } from "@/lib/db/schema";
import { findProducts } from "@/lib/shop";
import { sensible } from "@/lib/shop-check";
import { shopLinks } from "@/lib/stylist/gaps";
import { slotOf, type Color, type Kind } from "@/lib/wardrobe";

/** `checker` is whose allowance pays for the common-sense check. Guests have none. */
export async function Products({ gap, profile, checker, limit, round }: { gap: { name: string; kind: Kind; color?: Color }; profile: Profile; checker: string | null; limit?: number; round: number }) {
  const products = await findProducts(gap, profile, { limit, round, ...(checker && { check: (found) => sensible(checker, gap.name, profile.shopFor, found) }) });
  if (!products?.length) {
    return (
      <p className="none">
        {products ? "Nothing suitable right now. " : "Live products are not loading. "}
        Search {shopLinks(gap.name, profile.shopFor).map((s, i) => <span key={s.store}>{i > 0 && ", "}<a href={s.url} target="_blank" rel="noreferrer">{s.store}</a></span>)}
      </p>
    );
  }
  return (
    <ul className={`products${slotOf(gap) === "shoes" ? " whole" : ""}${limit === 1 ? " one" : ""}`}>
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

/** Holds the place of a single product. */
export const OneWaiting = () => <ul className="products one waiting" aria-label="Loading a product"><li className="tile product"><span className="art" /></li></ul>;
