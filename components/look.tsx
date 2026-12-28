import Link from "next/link";
import type { ReactNode } from "react";
import type { Garment } from "@/lib/db/schema";
import { slotOf, type Slot } from "@/lib/wardrobe";
import { GarmentArt } from "./garment-art";

const ORDER: Slot[] = ["outer", "layer", "top", "dress", "bottom", "shoes", "accessory"];

/** One outfit laid out together, then listed. */
export function Look({ title, garments, actions, children }: { title: string; garments: Garment[]; actions?: ReactNode; children?: ReactNode }) {
  const pieces = [...garments].sort((a, b) => ORDER.indexOf(slotOf(a)) - ORDER.indexOf(slotOf(b)));
  return (
    <article className="look">
      <div className="flatlay" data-count={pieces.length}>
        {pieces.map((g) => <Link key={g.id} href={`/wardrobe/${g.id}`} tabIndex={-1} aria-hidden="true"><GarmentArt {...g} name="" /></Link>)}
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
