"use client";

import { useLayoutEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { chooseOutfit } from "@/app/actions";

// Set by the tap, so that the moment plays once and not on every visit.
let tapped = false;

/** Saves the outfit for the day, and lets the page that shows it next know that it was just chosen. */
export async function wearToday(day: string, ids: string[]) {
  tapped = true;
  await chooseOutfit(day, ids);
}

/** Lies over the whole box of an outfit, so a tap anywhere on it chooses the outfit. The box lights up at once, before it is saved. */
export function PickOutfit({ day, ids, label }: { day: string; ids: string[]; label: string }) {
  const [saving, save] = useTransition();
  const [failed, setFailed] = useState(false);
  const pick = () => save(async () => {
    setFailed(false);
    // Long enough to see which one was picked before the page moves on.
    await new Promise((next) => setTimeout(next, 450));
    await wearToday(day, ids).catch(() => { tapped = false; setFailed(true); });
  });
  return (
    <>
      <button type="button" className="choose" aria-pressed={saving} aria-label={`Wear this: ${label}`} onClick={() => { if (!saving) pick(); }} />
      {failed && <p className="error" role="alert">That did not save. Tap it again.</p>}
    </>
  );
}

/** What the tap was for. Moves into view and plays once, straight after choosing. */
export function Dressed({ children }: { children: ReactNode }) {
  const box = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    if (!tapped || !box.current) return;
    tapped = false;
    box.current.dataset.fresh = "";
    box.current.focus({ preventScroll: true });
    box.current.scrollIntoView({ block: "start", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }, []);
  return <section ref={box} className="dressed-now" tabIndex={-1} aria-label="Today's outfit">{children}</section>;
}
