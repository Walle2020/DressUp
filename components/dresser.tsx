"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useRef, useState, useSyncExternalStore, useTransition, type CSSProperties } from "react";
import { chooseOutfit } from "@/app/actions";
import type { Garment } from "@/lib/db/schema";
import { bucketsOf } from "@/lib/buckets";
import type { Kind, Slot } from "@/lib/wardrobe";
import { canTryOn, kindsIn, offFor, plural, putOn, tapped, ZONE_KEYS, zoneOf, ZONES } from "@/lib/zones";
import { Figure } from "./figure";
import { GarmentArt } from "./garment-art";

/** Where each name sits beside the figure, in the drawing's own units. */
const AT: Record<Slot, number> = { accessory: -18, outer: 14, layer: 42, top: 70, dress: 101, bottom: 140, shoes: 206, special: 235 };
/** Where its line touches the figure. The three layers share one. */
const TOUCH: Partial<Record<Slot, number>> = { dress: 88, bottom: 86, shoes: 90 };

const TONES = { "Very light": "#efd0bb", Light: "#dcb092", Medium: "#bd8a66", Dark: "#8d5d40", "Very dark": "#5a3a2a" };
type Tone = keyof typeof TONES;
/** The figure's skin colour is remembered in this browser only. It says something about a person, so it is not sent anywhere. */
const tones = {
  key: "figure-tone",
  watch(changed: () => void) { window.addEventListener("storage", changed); return () => window.removeEventListener("storage", changed); },
  read(): Tone { try { const t = localStorage.getItem(tones.key); return t && Object.hasOwn(TONES, t) ? (t as Tone) : "Medium"; } catch { return "Medium"; } },
  save(t: Tone) { try { localStorage.setItem(tones.key, t); } catch { /* Private windows may refuse. */ } window.dispatchEvent(new Event("storage")); },
};

/** A wardrobe worn by someone: choose a part of them to see what you own for it, and a piece to put it on. */
export function Dresser({ garments, dressed, day, times, longHair }: { garments: Garment[]; dressed: string[]; day: string; times: Record<string, number>; longHair: boolean }) {
  const router = useRouter();
  const [saving, save] = useTransition();
  const [ids, setIds] = useState(dressed);
  const [settled, setSettled] = useState(false);
  const zones = ZONE_KEYS.filter((z) => garments.some((g) => zoneOf(g) === z));
  // The address remembers the chosen part, so that coming back from a piece's own page returns to it.
  const asked = useSearchParams().get("zone");
  const [zone, setZone] = useState<Slot>(zones.find((z) => z === asked) ?? zones.find((z) => z !== "accessory") ?? zones[0]);
  const [kind, setKind] = useState<Kind>();
  const tone = useSyncExternalStore(tones.watch, tones.read, () => "Medium" as Tone);
  const rack = useRef<HTMLUListElement>(null);
  const stage = useRef<HTMLDivElement>(null);

  const worn = ids.flatMap((id) => garments.find((g) => g.id === id) ?? []);
  const here = garments.filter((g) => zoneOf(g) === zone);
  const kinds = kindsIn(here);
  // Side by side by colour, as in a tidy closet.
  const shown = bucketsOf(kind ? here.filter((g) => g.kind === kind) : here, "color").flatMap((b) => b.items);
  const layers = zones.filter((z) => ["outer", "layer", "top"].includes(z));

  const go = (next: Slot) => {
    if (!zones.includes(next)) return;
    setSettled(true);
    // On a phone, make room for the clothes under the figure.
    if (window.matchMedia("(max-width: 55.99rem)").matches) stage.current?.scrollIntoView({ block: "start", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    if (next === zone) return;
    setZone(next);
    setKind(undefined);
    rack.current?.scrollTo({ left: 0 });
    window.history.replaceState(null, "", `?zone=${next}`);
  };

  return (
    <div className="dresser">
      <div className="stage" ref={stage} data-settled={settled ? "" : undefined}>
        <div className="unit">
        <Figure pieces={worn} dressing={{ off: offFor(zone), active: zone, tone: TONES[tone], longHair, onTap: (slot) => go(tapped(slot, zone, worn.map(zoneOf))) }}>
          <g className="lines">
            {layers.length > 0 && <path d={`M112 ${AT[layers[0]] + 8} H128 M128 ${AT[layers[0]] - 8} V${AT[layers.at(-1)!] + 8}`} />}
            {zones.map((z) => TOUCH[z] && <path key={z} d={`M${TOUCH[z]} ${AT[z]} H128`} />)}
          </g>
        </Figure>
        <div className="zones" role="group" aria-label="Parts of your wardrobe">
          {zones.map((z) => (
            <button key={z} type="button" aria-pressed={z === zone} style={{ "--at": AT[z] } as CSSProperties} onClick={() => go(z)}>
              {ZONES[z].label} <small>{garments.filter((g) => zoneOf(g) === z).length}</small>
            </button>
          ))}
        </div>
        </div>
        <div className="tones" role="group" aria-label="Skin tone of the figure">
          {(Object.keys(TONES) as Tone[]).map((t) => <button key={t} type="button" aria-label={t} aria-pressed={t === tone} style={{ background: TONES[t] }} onClick={() => tones.save(t)} />)}
        </div>
      </div>

      <section className="rack" aria-label={ZONES[zone].title}>
        <div className="heading">
          <h2 aria-live="polite">{ZONES[zone].title} <small>{here.length}</small></h2>
          <button type="button" className="button" disabled={saving || !worn.length} aria-busy={saving} onClick={() => save(async () => { await chooseOutfit(day, ids); router.push("/today"); })}>Wear this today</button>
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
                  ? <button type="button" className="tile" aria-pressed={ids.includes(g.id)} onClick={() => { setSettled(true); setIds(putOn(worn, g).map((p) => p.id)); }}>{face}</button>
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
