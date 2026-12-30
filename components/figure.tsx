import type { ReactNode } from "react";
import { isHighNeck } from "@/lib/stylist/sense";
import { COLORS, slotOf, type Kind, type Piece, type Slot } from "@/lib/wardrobe";
import shapes from "@/lib/worn.json";
import { isDark } from "./garment-art";

// Outlines and light come from scripts/worn.py. Everything there is already in the figure's units.
interface Shape { box: number[]; body: string; back?: string; sleeves?: string[]; collar?: string; sole?: string }
const { person, "hair-short": shortHair, "hair-long": longHair, ...clothes } = shapes;
const SHAPES = clothes as Record<string, Shape>;

export type Upper = "outer" | "layer" | "top";
/** Makes the figure a person whose clothes can be tapped. */
export interface Dressing {
  /** Taken off, so that what is underneath can be seen. */
  off: Slot[];
  active?: Slot;
  onTap: (slot: Slot) => void;
}

type Clothes = Piece & { id: string; accent?: string | null };

/** The shape a garment has when worn. Its name can say more than its kind. */
function shapeOf({ kind, name }: { kind: Kind; name: string }): string {
  if (kind === "sweater" || kind === "hoodie") {
    if (isHighNeck({ kind, name })) return "rollneck";
    if (/\b(quarter|half|1\/4|1\/2)[- ]?zip/i.test(name)) return "quarterzip";
    if (kind === "hoodie" && !/\bhood/i.test(name)) return "sweatshirt";
  }
  return kind;
}

const Light = ({ name, box: [x, y, width, height] }: { name: string; box: number[] }) => <image href={`/worn/${name}.webp`} x={x} y={y} width={width} height={height} preserveAspectRatio="none" />;

/** A print, turned to follow the cloth on a sleeve. Those with the same id are the same. */
function Print({ id, pattern, ink, turn }: { id: string; pattern: string; ink: string; turn: number }) {
  const size = { striped: 5.2, checked: 15, floral: 13, graphic: 130 }[pattern] ?? 10;
  return (
    <pattern id={id} width={size} height={pattern === "graphic" ? 300 : size} patternUnits="userSpaceOnUse" patternTransform={turn ? `rotate(${turn} 65 25)` : undefined}>
      {pattern === "striped" && <rect y="1" width="6" height="1.7" fill={ink} fillOpacity="0.85" />}
      {pattern === "checked" && [0, 1].map((flip) => (
        <g key={flip} transform={flip ? "matrix(0 1 1 0 0 0)" : undefined} fill={ink}>
          <rect y="1.2" width="15" height="3.6" fillOpacity="0.34" /><rect y="6.100" width="15" height="0.7" fillOpacity="0.62" /><rect y="8.200" width="15" height="0.7" fillOpacity="0.62" /><rect y="12.600" width="15" height="0.5" fillOpacity="0.4" />
        </g>
      ))}
      {pattern === "floral" && [[3, 3, 1], [9.500, 5, 0.72], [5, 9.500, 0.85], [11.500, 11, 0.55]].map(([x, y, k]) => (
        <g key={x} transform={`translate(${x} ${y}) scale(${k})`} fill={ink} fillOpacity="0.8">{[0, 72, 144, 216, 288].map((a) => <ellipse key={a} cy="-1.4" rx="0.85" ry="1.15" transform={`rotate(${a})`} />)}</g>
      ))}
      {pattern === "graphic" && <g fill={ink} fillOpacity="0.8"><circle cx="65" cy="49" r="7" /><rect x="56" y="60" width="18" height="1.800" /></g>}
    </pattern>
  );
}

const under = (n: string) => n.replace(/[^a-z0-9]/gi, "");

/** One garment on the figure: flat colour, any print, then the light on it. */
function Garment(p: Clothes) {
  const name = shapeOf(p);
  const shape = SHAPES[name];
  if (!shape) return null;
  const fill = p.hex ?? COLORS[p.color].hex;
  const dark = isDark(fill);
  const print = p.pattern && p.pattern !== "plain" && slotOf(p) !== "shoes" ? p.pattern : null;
  const ink = p.accent || (dark ? "#dfe3ea" : "#3a3638");
  const id = (turn: number) => `w-${print}-${under(fill)}-${under(ink)}-${turn + 90}`;
  const cloth = (d: string, turn = 0) => <g key={d}><path d={d} fill={fill} />{print && !(turn && print === "graphic") && <path d={d} fill={`url(#${id(turn)})`} />}</g>;
  const sole = shape.sole && <path d={shape.sole} fill={p.kind === "sneakers" ? "#f3f2ee" : "#1f1a1a"} />;
  return (
    <g className="worn">
      {print && <defs>{[0, 14, -14].map((turn) => <Print key={turn} id={id(turn)} pattern={print} ink={ink} turn={turn} />)}</defs>}
      {shape.sleeves?.map((d, i) => cloth(d, i ? -14 : 14))}
      {cloth(shape.body)}
      {shape.collar && cloth(shape.collar)}
      {p.kind !== "sandals" && sole}
      <Light name={name} box={shape.box} />
    </g>
  );
}

/** Someone to dress. They have no real face, because this is not a picture of the wearer. Their skin is set by --skin. */
function Body({ hair, onTap }: { hair: typeof longHair | typeof shortHair; onTap?: (slot: Slot) => void }) {
  const tap = (slot: Slot) => (onTap ? () => onTap(slot) : undefined);
  return (
    <g className="body">
      <path d={person.limbs} onClick={tap("bottom")} />
      <path d={person.trunk + person.arms} onClick={tap("top")} />
      {/* A plain underlayer, so that taking everything off still leaves someone dressed. */}
      <path d={person.underlayer} style={{ fill: "#d5d0d0" }} onClick={tap("top")} />
      <path d={person.neck + person.head} />
      <Light name="person" box={person.box} />
      <path d={hair.body} style={{ fill: "#3a2823" }} />
      <Light name={hair === longHair ? "hair-long" : "hair-short"} box={hair.box} />
    </g>
  );
}

/** An outfit as it is worn: shoes and bottoms, then each layer over the last. */
export function Figure({ pieces, label, long, whirl, dressing, children }: { pieces: Clothes[]; label?: string; long?: boolean; whirl?: boolean; dressing?: Dressing; children?: ReactNode }) {
  const find = (slot: Slot) => pieces.find((p) => slotOf(p) === slot);
  const on = (p?: Clothes) => (p && !dressing?.off.includes(slotOf(p)) ? p : undefined);
  const [dress, top, layer, outer, bottom, shoes] = [find("dress"), find("top"), find("layer"), find("outer"), find("bottom"), find("shoes")];
  const over = on(layer) ?? on(outer);
  // A shirt is tucked in when the outfit is smart or has a blazer over it.
  const tucked = Boolean(top && ["shirt", "blouse", "polo"].includes(top.kind) && bottom && bottom.kind !== "shorts" && (on(layer)?.kind === "blazer" || (top.formality >= 3 && bottom.formality >= 3)));

  /** One garment as something to tap, which slides away when it is taken off. */
  const part = (p?: Clothes, clip?: string) => {
    if (!p) return null;
    const drawing = <g key={p.id} className={whirl ? "whirl" : undefined} clipPath={clip}><Garment {...p} /></g>;
    if (!dressing) return drawing;
    const slot = slotOf(p);
    return (
      <g key={p.id} className="part" data-slot={slot} data-off={on(p) ? undefined : ""} data-active={dressing.active === slot ? "" : undefined} onClick={() => dressing.onTap(slot)}>
        {drawing}
      </g>
    );
  };
  const shirt = part(top, tucked ? "url(#worn-tucked)" : over ? "url(#worn-under)" : undefined);

  return (
    <svg className="figure" viewBox={dressing ? "-6 -36 216 286" : "14 -30 102 272"} role={dressing ? undefined : "img"} aria-hidden={dressing ? true : undefined} aria-label={dressing ? undefined : label ?? pieces.map((p) => p.name).join(", ")}>
      <ellipse cx="65" cy="232" rx="42" ry="5.500" fill="url(#floor)" />
      {long && <path d={longHair.back} fill="#2a1b18" />}
      {/* The inside of each collar, behind the neck. */}
      {[outer, layer, top, dress].map((p) => {
        const back = on(p) && SHAPES[shapeOf(p!)]?.back;
        return back && <g key={p!.id}><path d={back} fill={p!.hex ?? COLORS[p!.color].hex} /><path d={back} fillOpacity="0.42" /></g>;
      })}
      {shoes?.kind === "sandals" && <path d={SHAPES.sandals.sole} fill="#a8835c" />}
      <Body hair={long ? longHair : shortHair} onTap={dressing?.onTap} />
      {part(shoes)}
      {tucked ? <>{shirt}{part(bottom)}</> : <>{part(bottom)}{shirt}</>}
      {part(dress)}
      {part(layer)}
      {part(outer)}
      {children}
    </svg>
  );
}
