"use client";

import { useLayoutEffect, useRef, useTransition, type ReactNode } from "react";
import { chooseOutfit } from "@/app/actions";

// Set by the tap, so that the moment plays once and not on every visit.
let tapped = false;

/** Saves the outfit for the day, and lets the page that shows it next know that it was just chosen. */
export async function wearToday(day: string, ids: string[]) {
  tapped = true;
  await chooseOutfit(day, ids);
}

export function WearButton({ day, ids }: { day: string; ids: string[] }) {
  const [saving, save] = useTransition();
  return <button type="button" className="button" disabled={saving} aria-busy={saving} onClick={() => save(() => wearToday(day, ids))}>Wear this</button>;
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
