import type { ReactNode } from "react";
import { isHighNeck } from "@/lib/stylist/sense";
import { slotOf, type Kind, type Piece, type Slot } from "@/lib/wardrobe";
import { Drawing, Front } from "./garment-art";

const WIDTH = 130;
const HEIGHT = 246;
/** Tops are drawn at this size. Bottoms are drawn flat at a smaller one, so they are scaled to meet them. */
const TOP = { x: 15, y: 0 };
/** How each lower garment hangs: its scale, where its waist or shoulder is drawn, and where its hem is. */
const LOWER: Partial<Record<Kind, { scale: number; from: number; hem: number }>> = {
  jeans: { scale: 1.13, from: 8, hem: 116 }, trousers: { scale: 1.17, from: 8, hem: 116 },
  shorts: { scale: 1.08, from: 20, hem: 80 }, skirt: { scale: 1.12, from: 14, hem: 106 }, dress: { scale: 1.2, from: 11, hem: 116 },
};
const WAIST = 87;
/** Where the ankles are on a person. Trousers stop here, and feet start. */
const FLOOR = 213;

export type Upper = "outer" | "layer" | "top";
/** Makes the figure a person whose clothes can be tapped. */
export interface Dressing {
  /** Taken off, so that what is underneath can be seen. */
  off: Slot[];
  active?: Slot;
  onTap: (slot: Slot) => void;
  /** Skin colour. */
  tone: string;
  longHair?: boolean;
}

const LEFT = {
  straight: "M47 25 C40 27 37 33 36 40 C34 52 31.500 62 29.500 69 C27.500 77 25 84 24.200 90 C22.500 94 21.300 99 22.200 104 C23 108.500 25.300 111 27 110.400 C29 109.700 29.300 105 29.600 101.500 C31 103 32.500 102.300 32.300 100 C32 96.500 31 94 30.800 91 C33 84 36.500 76 39 68 C41.500 60 45 52 48 46 Z",
  bent: "M47 25 C38 27 33 34 29 42 C25 49 21 56 19.800 62 C18.800 69 19.800 81 20.200 91 C18.700 95 17.800 100 18.900 105 C19.800 109.500 22.200 111.600 23.900 110.900 C25.800 110 26 105.500 26.100 102 C27.600 103.300 29 102.500 28.700 100.200 C28.200 97 27 95 26.700 92 C28.500 84 30.500 75 31.800 67 C35 60 41 52 48 46 Z",
  leg: "M46.500 92 C44.800 112 46 130 47 146 C45.800 158 46.300 172 48 187 C48.800 197 48.700 205 48.100 215 L55.400 215 C55.600 205 57 195 57.800 184 C58.800 170 57.600 158 58.300 148 C60 132 62.600 118 65 106 L65 92 Z",
  foot: "M48 208 H55.500 C56 215 58 220 57.200 226 C56.600 230.500 54.500 232 51.800 232 C48.800 232 46.500 230.500 46 226 C45.400 220 47.600 215 48 208 Z",
};

const TRUNK = "M45 25 C46 41 49 54 50 66 C49.500 78 46.500 86 46.500 96 C49 105 57 108 65 108 C73 108 81 105 83.500 96 C83.500 86 80.500 78 80 66 C81 54 84 41 85 25 Z";
const UNDERLAYER = "M50.500 27 C49.500 36 48.500 40 47 42 C48 50 49.500 58 50 66 C49.500 78 46.500 86 46 100 L45.500 117 L63.500 117 L65 108 L66.500 117 L84.500 117 L84 100 C83.500 86 80.500 78 80 66 C80.500 58 82 50 83 42 C81.500 40 80.500 36 79.500 27 L76.500 27 C76 40 73 48 65 48 C57 48 54 40 53.500 27 Z";

/** Someone to dress. They have no face, because this is not a picture of the wearer. */
function Body({ bent, barefoot, tone, longHair, onTap }: { bent: boolean; barefoot: boolean; tone: string; longHair?: boolean; onTap: (slot: Slot) => void }) {
  const skin = (d: string) => <><path d={d} fill={tone} /><path d={d} fill="url(#skin)" /></>;
  const pair = (d: string) => <>{skin(d)}<g transform="matrix(-1 0 0 1 130 0)">{skin(d)}</g></>;
  return (
    <g className="body">
      {longHair && <path d="M65 -28 C47 -28 47.500 -8 47.500 6 C47.500 18 45.500 25 43 30 C52 34 58 32 61 26 L69 26 C72 32 78 34 87 30 C84.500 25 82.500 18 82.500 6 C82.500 -8 83 -28 65 -28 Z" fill="#33221f" />}
      <g onClick={() => onTap("bottom")}>{pair(LEFT.leg)}</g>
      {barefoot && <g onClick={() => onTap("shoes")}>{pair(LEFT.foot)}</g>}
      <g onClick={() => onTap("top")}>
        {skin(TRUNK)}
        {pair(bent ? LEFT.bent : LEFT.straight)}
        {/* A plain underlayer, so that taking everything off still leaves someone dressed. */}
        <path d={UNDERLAYER} fill="#cfcacb" /><path d={UNDERLAYER} fill="url(#skin)" />
      </g>
      {skin("M58 0 C58.500 9 58.300 13.500 56 17 C53 20.500 49 23 44.500 25.500 L65 34 L85.500 25.500 C81 23 77 20.500 74 17 C71.700 13.500 71.500 9 72 0 Z")}
      <path d="M58.300 6 C61 12 69 12 71.700 6 C71.600 10 71.700 12.500 72.300 14.500 C68 17 62 15.500 58.300 11 Z" fill="#000" fillOpacity="0.14" />
      <g transform="translate(0 4.500)">
        {skin("M51.800 -13.500 C49.400 -14 49.700 -7 52.600 -6.600 Z M78.200 -13.500 C80.600 -14 80.300 -7 77.400 -6.600 Z")}
        {skin("M65 -29 C74.500 -29 79 -22.500 78.500 -13 C78 -3.500 72 5.500 65 5.500 C58 5.500 52 -3.500 51.500 -13 C51 -22.500 55.500 -29 65 -29 Z")}
        <path d={longHair ? "M51 -8 C48.500 -24 54 -32 65.500 -32 C76.500 -32 81.500 -24 79 -8 C78 -15 75 -20 66 -24.500 C58 -21 52.500 -16 51 -8 Z" : "M51.300 -10 C48.800 -24 54 -32 65.500 -32 C76.500 -32 81.300 -24 78.700 -10 C77.800 -13.500 77.500 -16.500 76 -19 C70.500 -18.500 61 -19 57 -23 C55.500 -19.500 52.200 -15.500 51.300 -10 Z"} fill="url(#hair)" />
      </g>
    </g>
  );
}

/** An outfit put together as it is worn: shoes and bottoms, then each layer over the last. */
export function Figure({ pieces, label, dressing, children }: { pieces: (Piece & { id: string })[]; label?: string; dressing?: Dressing; children?: ReactNode }) {
  const find = (slot: Slot) => pieces.find((p) => slotOf(p) === slot);
  const on = (p?: Piece) => (p && !dressing?.off.includes(slotOf(p)) ? p : undefined);
  const [dress, top, layer, outer, bottom, shoes] = [find("dress"), find("top"), find("layer"), find("outer"), find("bottom"), find("shoes")];
  const [over, jacket] = [on(layer), on(outer)];
  const low = dress ?? bottom;
  const fit = low && LOWER[low.kind];
  const start = dress ? 11 : WAIST;
  const hem = fit ? start + (fit.hem - fit.from) * fit.scale : 105;
  const covered = low?.kind === "jeans" || low?.kind === "trousers";
  // Drawn flat, trousers look wider than they do on.
  const wide = (fit?.scale ?? 1) * (dress || low?.kind === "skirt" ? 1 : 0.92);
  const drop = dressing ? 0 : Math.max(0, (HEIGHT - (hem + (shoes ? (covered ? 22 : 32) : 4))) / 2 - 2);
  // A shirt is tucked in when the outfit is smart or has a jacket over it.
  const tucked = Boolean(top && ["shirt", "blouse", "polo"].includes(top.kind) && bottom && bottom.kind !== "shorts" && (over?.kind === "blazer" || (top.formality >= 3 && bottom.formality >= 3)));
  const pullover = over && ["sweater", "hoodie"].includes(over.kind);
  const feet = dressing ? { x: covered ? 16.7 : 13.3, y: FLOOR - 2 } : { x: covered ? 16.7 : 10, y: hem + (covered ? -2 : 9) };

  /** One garment as something to tap, which slides away when it is taken off. */
  const part = (p: Piece, drawing: ReactNode) => {
    if (!dressing) return drawing;
    const slot = slotOf(p);
    return (
      <g key={p.id} className="part" data-slot={slot} data-off={on(p) ? undefined : ""} data-active={dressing.active === slot ? "" : undefined} onClick={() => dressing.onTap(slot)}>
        {drawing}
      </g>
    );
  };
  const upper = (p: Piece, clip?: string) => <g key={p.id} className="worn" clipPath={clip}><Drawing {...p} worn /></g>;
  const lower = low && fit && part(low,
    <g clipPath={dress || (tucked && !over && !jacket) ? undefined : "url(#worn-below)"}><g className="worn" transform={`translate(${WIDTH / 2 - 50 * wide} ${start - fit.from * fit.scale}) scale(${wide} ${fit.scale})`}><Drawing {...low} worn={Boolean(dressing || (dress && (layer || outer)))} /></g></g>,
  );
  // Under a closed layer only the neckline shows, and under a roll neck not even that.
  const under = top && !(over && isHighNeck(over)) && part(top,
    <g transform={`translate(${TOP.x} ${TOP.y})`}>{over || jacket ? upper(top, pullover ? "url(#worn-neck)" : top.kind === "shirt" && !jacket ? (tucked ? "url(#worn-tucked)" : undefined) : "url(#worn-under)") : <g className="worn" clipPath={tucked ? "url(#worn-tucked)" : undefined}><Drawing {...top} worn={Boolean(dressing)} /></g>}</g>,
  );
  const outermost = jacket ?? over ?? on(top) ?? dress;

  return (
    <svg className="figure" viewBox={dressing ? "-6 -36 216 286" : `0 0 ${WIDTH} ${HEIGHT}`} role={dressing ? undefined : "img"} aria-hidden={dressing ? true : undefined} aria-label={dressing ? undefined : label ?? pieces.map((p) => p.name).join(", ")}>
      {dressing && <><ellipse cx="65" cy="231" rx="46" ry="6" fill="url(#floor)" /><Body bent={Boolean(outermost && ["tshirt", "polo", "dress"].includes(outermost.kind))} barefoot={!shoes} tone={dressing.tone} longHair={dressing.longHair} onTap={dressing.onTap} /></>}
      <g transform={`translate(0 ${drop})`}>
        {shoes && part(shoes, [1, -1].map((side) => (
          <g key={side} className="worn" transform={`translate(${WIDTH / 2 + side * feet.x} ${feet.y}) scale(${side * 1.12} 1.12) rotate(-7)`}><Front {...shoes} /></g>
        )))}
        {tucked ? <>{under}{lower}</> : <>{lower}{under}</>}
        {[layer, outer].map((p) => p && part(p, <g key={p.id} transform={`translate(${TOP.x} ${p.kind === "coat" ? -2.5 : 0}) scale(1 ${p.kind === "coat" ? 1.16 : 1})`}>{upper(p, p === layer && jacket ? "url(#worn-under)" : undefined)}</g>))}
      </g>
      {children}
    </svg>
  );
}
