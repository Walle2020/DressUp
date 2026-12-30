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
/** An outfit put together as it is worn: shoes and bottoms, then each layer over the last. */
export function Figure({ pieces, label }: { pieces: (Piece & { id: string })[]; label?: string }) {
  const find = (slot: Slot) => pieces.find((p) => slotOf(p) === slot);
  const [dress, top, layer, outer, bottom, shoes] = [find("dress"), find("top"), find("layer"), find("outer"), find("bottom"), find("shoes")];
  const low = dress ?? bottom;
  const fit = low && LOWER[low.kind];
  const start = dress ? 11 : WAIST;
  const hem = fit ? start + (fit.hem - fit.from) * fit.scale : 105;
  const covered = low?.kind === "jeans" || low?.kind === "trousers";
  // Drawn flat, trousers look wider than they do on.
  const wide = (fit?.scale ?? 1) * (dress || low?.kind === "skirt" ? 1 : 0.92);
  const drop = Math.max(0, (HEIGHT - (hem + (shoes ? (covered ? 22 : 32) : 4))) / 2 - 2);
  // A shirt is tucked in when the outfit is smart or has a jacket over it.
  const tucked = Boolean(top && ["shirt", "blouse", "polo"].includes(top.kind) && bottom && bottom.kind !== "shorts" && (layer?.kind === "blazer" || (top.formality >= 3 && bottom.formality >= 3)));
  const pullover = layer && ["sweater", "hoodie"].includes(layer.kind);

  const upper = (p: Piece, clip?: string) => <g key={p.id} className="worn" clipPath={clip}><Drawing {...p} worn /></g>;
  const lower = low && fit && (
    <g clipPath={dress || (tucked && !layer && !outer) ? undefined : "url(#worn-below)"}><g className="worn" transform={`translate(${WIDTH / 2 - 50 * wide} ${start - fit.from * fit.scale}) scale(${wide} ${fit.scale})`}><Drawing {...low} worn={Boolean(dress && (layer || outer))} /></g></g>
  );
  // Under a closed layer only the neckline shows, and under a roll neck not even that.
  const under = top && !(layer && isHighNeck(layer)) && <g transform={`translate(${TOP.x} ${TOP.y})`}>{layer || outer ? upper(top, pullover ? "url(#worn-neck)" : top.kind === "shirt" && !outer ? (tucked ? "url(#worn-tucked)" : undefined) : "url(#worn-under)") : <g className="worn" clipPath={tucked ? "url(#worn-tucked)" : undefined}><Drawing {...top} /></g>}</g>;

  return (
    <svg className="figure" viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-label={label ?? pieces.map((p) => p.name).join(", ")}>
      <g transform={`translate(0 ${drop})`}>
        {shoes && [1, -1].map((side) => (
          <g key={side} className="worn" transform={`translate(${WIDTH / 2 + side * (covered ? 16.7 : 10)} ${hem + (covered ? -2 : 9)}) scale(${side * 1.12} 1.12) rotate(-7)`}><Front {...shoes} /></g>
        ))}
        {tucked ? <>{under}{lower}</> : <>{lower}{under}</>}
        {[layer, outer].map((p) => p && <g key={p.id} transform={`translate(${TOP.x} ${p.kind === "coat" ? -2.5 : 0}) scale(1 ${p.kind === "coat" ? 1.16 : 1})`}>{upper(p, p === layer && outer ? "url(#worn-under)" : undefined)}</g>)}
      </g>
    </svg>
  );
}
