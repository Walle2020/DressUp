import Link from "next/link";
import type { ReactNode } from "react";
import type { Garment } from "@/lib/db/schema";
import { slotOf, type Slot } from "@/lib/wardrobe";
import { Figure } from "./figure";
import { GarmentArt } from "./garment-art";
import { Worn } from "./worn";

const ORDER: Slot[] = ["outer", "layer", "top", "dress", "bottom", "shoes", "accessory"];

/** One outfit put together, with the pieces it is made of beside it. `pick` makes the whole box a button; `picked` marks the one being worn. With `real`, the drawing gives way to a realistic picture. */
export function Look({ title, garments, long, real, pick, picked, actions, children }: { title: string; garments: Garment[]; long: boolean; real?: { ready?: string }; pick?: ReactNode; picked?: boolean; actions?: ReactNode; children?: ReactNode }) {
  const pieces = [...garments].sort((a, b) => ORDER.indexOf(slotOf(a)) - ORDER.indexOf(slotOf(b)));
  return (
    <article className="look">
      <div className="outfit" data-picked={picked ? "" : undefined}>
        {real ? <Worn ids={pieces.map((g) => g.id)} ready={real.ready} label={`Worn together: ${pieces.map((g) => g.name).join(", ")}`}><Figure pieces={pieces} long={long} /></Worn> : <Figure pieces={pieces} long={long} />}
        <ul>
          {pieces.map((g) => (
            <li key={g.id}>{pick ? <span><GarmentArt {...g} decorative /></span> : <Link href={`/wardrobe/${g.id}`} tabIndex={-1} aria-hidden="true"><GarmentArt {...g} decorative /></Link>}</li>
          ))}
        </ul>
        {pick}
      </div>
      <h2>{title}</h2>
      {actions && <div className="row">{actions}</div>}
      <ul className="pieces">
        {pieces.map((g) => <li key={g.id}><Link href={`/wardrobe/${g.id}`}>{g.name}</Link>{g.brand && <span>{g.brand}</span>}</li>)}
      </ul>
      {children}
    </article>
  );
}
