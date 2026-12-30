"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import type { Garment } from "@/lib/db/schema";
import { bucketsOf } from "@/lib/buckets";
import type { Kind, Slot } from "@/lib/wardrobe";
import { canTryOn, kindsIn, onTop, plural, putOn, ZONE_KEYS, zoneOf, ZONES } from "@/lib/zones";
import { wearToday } from "./dressed";
import { GarmentArt } from "./garment-art";
import { Stage } from "./stage";

/** A wardrobe worn by someone: choose a part of them to see what you own for it, and a piece to put it on. */
export function Dresser({ garments, dressed, day, times, longHair }: { garments: Garment[]; dressed: string[]; day: string; times: Record<string, number>; longHair: boolean }) {
  const router = useRouter();
  const [saving, save] = useTransition();
  const [ids, setIds] = useState(dressed);
  const zones = ZONE_KEYS.filter((z) => garments.some((g) => zoneOf(g) === z));
  // The address remembers the chosen part, so that coming back from a piece's own page returns to it.
  const asked = useSearchParams().get("zone");
  const worn = ids.flatMap((id) => garments.find((g) => g.id === id) ?? []);
  // Otherwise it opens on whatever shows on top.
  const [zone, setZone] = useState<Slot>(zones.find((z) => z === asked) ?? onTop(worn) ?? zones.find((z) => z !== "accessory") ?? zones[0]);
  const [kind, setKind] = useState<Kind>();
  const rack = useRef<HTMLUListElement>(null);

  const here = garments.filter((g) => zoneOf(g) === zone);
  const kinds = kindsIn(here);
  // Side by side by colour, as in a tidy closet.
  const shown = bucketsOf(kind ? here.filter((g) => g.kind === kind) : here, "color").flatMap((b) => b.items);

  const go = (next: Slot) => {
    setZone(next);
    setKind(undefined);
    rack.current?.scrollTo({ left: 0 });
    window.history.replaceState(null, "", `?zone=${next}`);
  };

  return (
    <div className="dresser">
      <Stage worn={worn} zones={zones} zone={zone} onZone={go} longHair={longHair} label="Parts of your wardrobe"
        counts={Object.fromEntries(zones.map((z) => [z, garments.filter((g) => zoneOf(g) === z).length]))} />

      <section className="rack" aria-label={ZONES[zone].title}>
        <div className="heading">
          <h2 aria-live="polite">{ZONES[zone].title} <small>{here.length}</small></h2>
          <button type="button" className="button" disabled={saving || !worn.length} aria-busy={saving} onClick={() => save(async () => { await wearToday(day, ids); router.push("/today"); })}>Wear this today</button>
        </div>
        {kinds.length > 1 && (
          <div className="chips" role="group" aria-label="Kind">
            <button type="button" className={kind ? "" : "on"} aria-pressed={!kind} onClick={() => setKind(undefined)}>All</button>
            {kinds.map((k) => <button key={k.kind} type="button" className={kind === k.kind ? "on" : ""} aria-pressed={kind === k.kind} onClick={() => setKind(k.kind)}>{plural(k.kind)} {k.n}</button>)}
          </div>
        )}
        <ul ref={rack} key={zone + kind}>
          {shown.map((g) => {
            const detail = [g.brand, times[g.id] && `worn ${times[g.id]}×`].filter(Boolean).join(", ");
            const face = <><span className="art"><GarmentArt {...g} decorative /></span><strong>{g.name}</strong></>;
            return (
              <li key={g.id}>
                {canTryOn(g)
                  ? <button type="button" className="tile" aria-pressed={ids.includes(g.id)} onClick={() => { setIds(putOn(worn, g).map((p) => p.id)); }}>{face}</button>
                  : <Link className="tile" href={`/wardrobe/${g.id}`}>{face}</Link>}
                <small>{detail && <>{detail}, </>}<Link href={`/wardrobe/${g.id}`} aria-label={`Edit ${g.name}`}>{detail ? "edit" : "Edit"}</Link></small>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
