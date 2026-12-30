"use client";

import { useRef, useState, type CSSProperties } from "react";
import type { Garment } from "@/lib/db/schema";
import type { Slot } from "@/lib/wardrobe";
import { offFor, tapped, zoneOf, ZONES } from "@/lib/zones";
import { Figure } from "./figure";
import { saveTone, TONE_KEYS, TONES, useTone } from "./tone";

/** Where each name sits beside the figure, in the drawing's own units. */
const AT: Record<Slot, number> = { accessory: -18, outer: 14, layer: 42, top: 70, dress: 101, bottom: 140, shoes: 206, special: 235 };
/** Where its line touches the figure. The three layers share one. */
const TOUCH: Partial<Record<Slot, number>> = { dress: 88, bottom: 86, shoes: 90 };

/** Where the clothes sit under the figure and not beside it, brings the figure to the top so that both can be seen. */
export function showBelow(stage?: Element | null) {
  const rack = stage?.nextElementSibling;
  if (!stage || !rack || rack.getBoundingClientRect().top < stage.getBoundingClientRect().bottom) return;
  stage.scrollIntoView({ block: "start", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
}

/** A dressed person whose parts can be chosen, on the drawing or by name. */
export function Stage({ worn, zones, zone, onZone, counts, longHair, label }: {
  worn: Garment[]; zones: Slot[]; zone?: Slot; onZone: (zone: Slot) => void; counts?: Partial<Record<Slot, number>>; longHair: boolean; label: string;
}) {
  const [settled, setSettled] = useState(false);
  const tone = useTone();
  const stage = useRef<HTMLDivElement>(null);
  const layers = zones.filter((z) => ["outer", "layer", "top"].includes(z));

  const go = (next: Slot) => {
    if (!zones.includes(next)) return;
    setSettled(true);
    showBelow(stage.current);
    if (next !== zone) onZone(next);
  };

  return (
    <div className="stage" ref={stage} data-settled={settled ? "" : undefined}>
      <div className="unit">
        <Figure pieces={worn} long={longHair} dressing={{ off: zone ? offFor(zone) : [], active: zone, onTap: (slot) => go(zone ? tapped(slot, zone, worn.map(zoneOf)) : slot) }}>
          <g className="lines">
            {layers.length > 0 && <path d={`M112 ${AT[layers[0]] + 8} H128 M128 ${AT[layers[0]] - 8} V${AT[layers.at(-1)!] + 8}`} />}
            {zones.map((z) => TOUCH[z] && <path key={z} d={`M${TOUCH[z]} ${AT[z]} H128`} />)}
          </g>
        </Figure>
        <div className="zones" role="group" aria-label={label}>
          {zones.map((z) => (
            <button key={z} type="button" aria-pressed={z === zone} style={{ "--at": AT[z] } as CSSProperties} onClick={() => go(z)}>
              {ZONES[z].label}{counts && <> <small>{counts[z]}</small></>}
            </button>
          ))}
        </div>
      </div>
      <div className="tones" role="group" aria-label="Skin tone of the figure">
        {TONE_KEYS.map((t) => <button key={t} type="button" aria-label={t} aria-pressed={t === tone} style={{ background: TONES[t] }} onClick={() => saveTone(t)} />)}
      </div>
    </div>
  );
}
