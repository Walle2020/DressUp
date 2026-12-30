"use client";

import { useState, useTransition, type ReactNode } from "react";
import { rateOutfit } from "@/app/actions";
import { FELT, type Felt } from "@/lib/stylist/learn";

const THANKS: Record<Felt, string> = {
  great: "Good to know. Those pieces will come up together more often.",
  fine: "Noted. Nothing changes.",
  off: "Noted. You'll see those pieces together less often.",
};

/** Asks about the last outfit, once, the next time its owner is here. One tap, and it goes away by itself. */
export function Feel({ day, when, felt, children }: { day: string; when: string; felt: Felt | null; children: ReactNode }) {
  const [answer, setAnswer] = useState<Felt>();
  const [saving, save] = useTransition();
  if (answer && !saving) return <p className="note" role="status">{THANKS[answer]}</p>;
  if (felt && !saving) return null;
  return (
    <section className="feel" aria-label={`${when} outfit`}>
      {children}
      <div>
        <h2>How did {when} outfit feel?</h2>
        <div className="row">
          {(Object.keys(FELT) as Felt[]).map((f) => <button key={f} type="button" className="button quiet" disabled={saving} onClick={() => save(async () => { await rateOutfit(day, f); setAnswer(f); })}>{FELT[f]}</button>)}
        </div>
      </div>
    </section>
  );
}
