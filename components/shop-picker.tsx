"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition, type ReactNode } from "react";
import type { Garment } from "@/lib/db/schema";
import { slotOf, type Color, type Kind, type Slot } from "@/lib/wardrobe";
import { plural, ZONE_KEYS, ZONES } from "@/lib/zones";
import { GarmentArt } from "./garment-art";
import { showBelow, Stage } from "./stage";

/** Colours for the drawings, so that the row looks like a rail and not a list. */
const SHOWN: Partial<Record<Kind, Color>> = {
  tshirt: "white", polo: "navy", shirt: "light blue", blouse: "cream", sweater: "cream", cardigan: "beige", hoodie: "grey", blazer: "navy", jacket: "olive", coat: "beige", raincoat: "navy",
  jeans: "denim", trousers: "beige", shorts: "navy", skirt: "black", dress: "burgundy", sneakers: "white", shoes: "brown", boots: "brown", sandals: "beige",
};

/** Choose a part of the figure, then a kind of garment, to see what shops have. `children` are the products for `want`. */
export function ShopPicker({ worn, kinds, want, longHair, children }: { worn: Garment[]; kinds: Kind[]; want: Kind | null; longHair: boolean; children: ReactNode }) {
  const router = useRouter();
  const [loading, load] = useTransition();
  const box = useRef<HTMLDivElement>(null);
  const [picked, setPicked] = useState(want);
  const zone: Slot | undefined = picked ? slotOf({ kind: picked }) : undefined;
  const zones = ZONE_KEYS.filter((z) => kinds.some((kind) => slotOf({ kind }) === z));
  const choose = (kind: Kind | null) => {
    setPicked(kind);
    load(() => router.replace(kind ? `/shop?want=${kind}` : "/shop", { scroll: false }));
  };
  const here = zone ? kinds.filter((kind) => slotOf({ kind }) === zone) : kinds;

  return (
    <div className="dresser" ref={box}>
      <Stage worn={worn} zones={zones} zone={zone} onZone={(z) => choose(kinds.find((kind) => slotOf({ kind }) === z)!)} longHair={longHair} label="What to shop for" />
      <section className="rack" aria-label="What shops have" aria-busy={loading}>
        {zone && picked ? (
          <>
            <div className="heading">
              <h2 aria-live="polite">{here.length > 1 ? ZONES[zone].title : plural(picked)}</h2>
              <button type="button" className="link" onClick={() => choose(null)}>Show everything</button>
            </div>
            {here.length > 1 && (
              <div className="chips" role="group" aria-label="Kind">
                {here.map((k) => <button key={k} type="button" className={k === picked ? "on" : ""} aria-pressed={k === picked} onClick={() => choose(k)}>{plural(k)}</button>)}
              </div>
            )}
            <div className="found">{children}</div>
          </>
        ) : (
          <>
            <p className="soft">Tap the figure, or pick from here.</p>
            <ul>
              {here.map((k) => (
                <li key={k}><button type="button" className="tile" onClick={() => { choose(k); requestAnimationFrame(() => showBelow(box.current?.firstElementChild)); }}><span className="art"><GarmentArt kind={k} color={SHOWN[k] ?? "grey"} decorative /></span><strong>{plural(k)}</strong></button></li>
              ))}
            </ul>
          </>
        )}
      </section>
    </div>
  );
}
