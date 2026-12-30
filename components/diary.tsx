import type { CSSProperties } from "react";
import type { Garment } from "@/lib/db/schema";
import { format } from "@/lib/dates";
import type { Felt } from "@/lib/stylist/learn";
import type { Payoff } from "@/lib/stylist/payoff";
import { COLORS } from "@/lib/wardrobe";
import { Figure } from "./figure";

/** Swatches of what was just put on, thrown in the air. */
export function Swatches({ pieces }: { pieces: Garment[] }) {
  const shades = pieces.map((p) => p.hex ?? COLORS[p.color].hex);
  return (
    <div className="swatches" aria-hidden="true">
      {Array.from({ length: 26 }, (_, i) => {
        const angle = (i / 26) * Math.PI * 2;
        const reach = 9 + ((i * 7) % 5) * 2.4;
        return <i key={i} style={{ background: shades[i % shades.length], "--x": `${(Math.cos(angle) * reach).toFixed(1)}rem`, "--y": `${(Math.sin(angle) * reach - 5).toFixed(1)}rem`, "--r": `${(i * 97) % 540}deg`, animationDelay: `${(i % 4) * 25}ms` } as CSSProperties} />;
      })}
    </div>
  );
}

export function Progress({ worn, total, fresh }: Payoff) {
  return (
    <div className="progress">
      <div className="bar" aria-hidden="true"><b style={{ width: `${((worn - fresh) / total) * 100}%` }} /><i style={{ width: `${(fresh / total) * 100}%` }} /></div>
      <p><strong>{worn} of {total}</strong> pieces worn{fresh > 0 && fresh < worn ? `, ${fresh} for the first time today` : ""}</p>
    </div>
  );
}

/** Outfits worn, newest first. Days without one are left out, since a gap is nobody's failure. */
export function Diary({ today, days, long }: { today?: Garment[]; days: { day: string; pieces: Garment[]; felt: Felt | null }[]; long: boolean }) {
  return (
    <section className="diary" aria-labelledby="diary">
      <h2 id="diary">Your diary</h2>
      {!today && <p>{days.length ? "Today is still open." : "Tap Wear this and today's outfit goes here. Before long you'll see what you really wear, and what you never do."}</p>}
      <ol>
        <li className={today ? "now" : "open"}>{today ? <Figure pieces={today} long={long} /> : <span />}<small>Today</small></li>
        {days.map((d) => <li key={d.day}><Figure pieces={d.pieces} long={long} /><small>{format(d.day, { weekday: "short", day: "numeric", month: "short" })}{d.felt === "great" && <em>Felt great</em>}</small></li>)}
      </ol>
    </section>
  );
}
