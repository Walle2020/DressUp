"use client";

import { useState, useTransition } from "react";
import { joinGarments, keepBoth } from "@/app/actions";
import { GarmentArt } from "@/components/garment-art";
import type { Garment } from "@/lib/db/schema";
import { format } from "@/lib/dates";

/** What tells two similar pieces apart: the brand, and where it came from. */
const about = (g: Garment) => [
  g.brand,
  g.purchasedOn ? `bought ${format(g.purchasedOn, { month: "short", year: "numeric" })}` : { gmail: "from an order", receipt: "from a receipt", manual: "added by you", photo: "from a photo", sample: "" }[g.source],
].filter(Boolean).join(", ");

function Face({ g }: { g: Garment }) {
  return <><span className="art"><GarmentArt {...g} decorative /></span><strong>{g.name}</strong><small>{about(g)}</small></>;
}

/** Asks whether a piece is one that is already here. Tapping the match joins them. */
export function Double({ piece, candidates, left }: { piece: Garment; candidates: Garment[]; left: number }) {
  const [pending, start] = useTransition();
  const [failed, setFailed] = useState(false);
  const run = (action: () => Promise<void>) => start(async () => {
    setFailed(false);
    await action().catch(() => setFailed(true));
  });
  const one = candidates.length === 1;
  return (
    <section className="double" aria-busy={pending} aria-label="Possible double">
      <div>
        <h2>{one ? "Are these the same?" : "Is it one of these?"}</h2>
        <p>{one ? "Tap the match and DressUp keeps one." : "Tap the match, if there is one, and DressUp keeps one."}{left > 1 && ` ${left - 1} more to go after this.`}</p>
      </div>
      <div className="pair">
        <div className="tile"><Face g={piece} /></div>
        <ul>
          {candidates.map((g) => (
            <li key={g.id}><button type="button" className="tile" disabled={pending} onClick={() => run(() => joinGarments(piece.id, g.id))} aria-label={`Same as ${g.name}${g.brand ? `, ${g.brand}` : ""}`}><Face g={g} /></button></li>
          ))}
        </ul>
      </div>
      <div className="row"><button type="button" className="button quiet" disabled={pending} onClick={() => run(() => keepBoth(piece.id))}>{one ? "No, I own both" : "None of these"}</button></div>
      {failed && <p className="error" role="alert">That did not save. Try again.</p>}
    </section>
  );
}
