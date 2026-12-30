"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { chooseOutfit } from "@/app/actions";
import { slotOf, type Piece, type Slot } from "@/lib/wardrobe";
import { Figure } from "./figure";

export type SpinPiece = Piece & { accent?: string | null };
/** The order the pieces settle in, as you would get dressed. */
const REELS: Slot[] = ["shoes", "bottom", "dress", "top", "layer", "outer"];
const TICK = 85;

/** Spins the wardrobe and lands on an outfit. Every one it can land on suits the day. */
export function Spin({ outfits, closet, day, long }: { outfits: string[][]; closet: SpinPiece[]; day: string; long: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const last = useRef(-1);
  const [shown, setShown] = useState<SpinPiece[]>([]);
  const [spinning, setSpinning] = useState(false);
  const [saving, save] = useTransition();
  const piecesOf = (ids: string[]) => ids.flatMap((id) => closet.find((p) => p.id === id) ?? []);
  useEffect(() => () => clearTimeout(timer.current), []);

  const spin = () => {
    clearTimeout(timer.current);
    let next = Math.floor(Math.random() * outfits.length);
    if (next === last.current) next = (next + 1) % outfits.length;
    last.current = next;
    const final = piecesOf(outfits[next]);
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return setShown(final);
    const reels = REELS.flatMap((slot) => {
      const goal = final.find((p) => slotOf(p) === slot);
      return goal ? [{ goal, choices: closet.filter((p) => slotOf(p) === slot) }] : [];
    });
    setSpinning(true);
    let tick = 0;
    const turn = () => {
      // One reel settles every five turns, and the last few turns slow down.
      const settled = Math.floor((tick - 7) / 5);
      if (settled > 0 && (tick - 7) % 5 === 0) navigator.vibrate?.(12);
      setShown(reels.map(({ goal, choices }, i) => (i < settled ? goal : choices[(tick * 3 + i) % choices.length])));
      if (settled >= reels.length) {
        setShown(final);
        return setSpinning(false);
      }
      tick += 1;
      timer.current = setTimeout(turn, TICK + Math.max(0, tick - 7 - (reels.length - 1) * 5) * 28);
    };
    turn();
  };
  const close = () => { clearTimeout(timer.current); setSpinning(false); dialog.current?.close(); };

  return (
    <>
      <button type="button" className="button quiet" onClick={() => { dialog.current?.showModal(); spin(); }}>Surprise me</button>
      <dialog ref={dialog} className="spin" aria-label="A surprise outfit" onClose={() => { clearTimeout(timer.current); setSpinning(false); }} onClick={(e) => { if (e.target === e.currentTarget) close(); }}>
        <div className="spinner" data-spinning={spinning ? "" : undefined}>
          <button type="button" className="shut" aria-label="Close" onClick={close}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6 18 18 M18 6 6 18" /></svg></button>
          <Figure pieces={shown} long={long} whirl={spinning} />
          <div className="landed" role="status">
            {spinning ? <p>Spinning through your {closet.length} pieces</p> : (
              <ul>{[...shown].sort((a, b) => REELS.indexOf(slotOf(b)) - REELS.indexOf(slotOf(a))).map((p) => <li key={p.id}><Link href={`/wardrobe/${p.id}`}>{p.name}</Link></li>)}</ul>
            )}
          </div>
          <div className="row">
            <button type="button" className="button" disabled={spinning || saving} aria-busy={saving} onClick={() => save(async () => { await chooseOutfit(day, shown.map((p) => p.id)); close(); })}>Wear this</button>
            <button type="button" className="button quiet" disabled={spinning || saving} onClick={spin}>Spin again</button>
          </div>
        </div>
      </dialog>
    </>
  );
}
