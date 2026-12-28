import Link from "next/link";
import { clearSample, reviewGarments } from "../actions";
import { ActionButton } from "@/components/client";
import { GarmentArt } from "@/components/garment-art";
import { requireUser } from "@/lib/auth";
import { getGarments } from "@/lib/data";
import { KINDS, slotOf, type Slot } from "@/lib/wardrobe";

const SECTIONS: [Slot, string][] = [
  ["top", "Tops"], ["dress", "Dresses"], ["layer", "Layers"], ["bottom", "Bottoms"],
  ["outer", "Coats and jackets"], ["shoes", "Shoes"], ["accessory", "Accessories"], ["special", "Swim, snow and slippers"],
];

export default async function Wardrobe() {
  const user = await requireUser();
  const garments = await getGarments(user.id);
  const review = garments.filter((g) => g.status === "review");
  const owned = garments.filter((g) => g.status === "owned");
  const keepable = review.filter((g) => !g.returnedOn).map((g) => g.id);
  return (
    <>
      <div className="heading">
        <h1>Your wardrobe</h1>
        <Link className="button" href="/wardrobe/add">Add clothes</Link>
      </div>

      {review.length > 0 && (
        <section className="outfit">
          <h2>Are these yours?</h2>
          <p>Receipts include gifts and things you sent back. Keep only what is in your wardrobe.{review.length > keepable.length && " Anything with a return email is marked."}</p>
          <ul className="review">
            {review.map((g) => (
              <li key={g.id}>
                <GarmentArt {...g} />
                <div>
                  <Link href={`/wardrobe/${g.id}`}>{g.name}</Link>
                  <small>{[g.brand, KINDS[g.kind].label, g.purchasedOn && `bought ${g.purchasedOn}`].filter(Boolean).join(", ")}</small>
                  {g.returnedOn && <small><strong>Return email on {g.returnedOn}</strong></small>}
                </div>
                <div className="row">
                  <ActionButton className="button small" action={reviewGarments.bind(null, [g.id], true)}>Keep</ActionButton>
                  <ActionButton className="button small quiet" action={reviewGarments.bind(null, [g.id], false)}>{g.returnedOn ? "Sent back" : "Not mine"}</ActionButton>
                </div>
              </li>
            ))}
          </ul>
          {keepable.length > 1 && <div className="row"><ActionButton action={reviewGarments.bind(null, keepable, true)}>{keepable.length < review.length ? `Keep the ${keepable.length} not returned` : `Keep all ${keepable.length}`}</ActionButton></div>}
        </section>
      )}

      {!garments.length && <div className="empty"><h2>Nothing here yet</h2><p>Scan your receipts, take a photo, or add a few favourites by hand.</p></div>}

      {SECTIONS.map(([slot, title]) => {
        const items = owned.filter((g) => slotOf(g) === slot);
        return items.length > 0 && (
          <section key={slot} className="section">
            <h2>{title}</h2>
            <ul className="rail wrap">
              {items.map((g) => <li key={g.id}><GarmentArt {...g} /><Link href={`/wardrobe/${g.id}`}>{g.name}</Link></li>)}
            </ul>
          </section>
        );
      })}

      {owned.some((g) => g.source === "sample") && (
        <ActionButton className="button quiet" action={clearSample} confirm="Remove all the sample clothes? Anything you added stays.">Remove sample clothes</ActionButton>
      )}
    </>
  );
}
