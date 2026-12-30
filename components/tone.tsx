"use client";

import { useEffect, useSyncExternalStore } from "react";

export const TONES = { "Very light": "#f0d3c0", Light: "#e0b699", Medium: "#c08f6d", Dark: "#8f6046", "Very dark": "#5e3f30" };
export type Tone = keyof typeof TONES;
export const TONE_KEYS = Object.keys(TONES) as Tone[];
const KEY = "figure-tone";

const watch = (changed: () => void) => { window.addEventListener("storage", changed); return () => window.removeEventListener("storage", changed); };
const read = (): Tone => { try { const t = localStorage.getItem(KEY); return t && Object.hasOwn(TONES, t) ? (t as Tone) : "Medium"; } catch { return "Medium"; } };

/** The figure's skin colour is remembered in this browser only. It says something about a person, so it is not sent anywhere. */
export const useTone = () => useSyncExternalStore(watch, read, () => "Medium" as Tone);
export function saveTone(t: Tone) {
  try { localStorage.setItem(KEY, t); } catch { /* Private windows may refuse. */ }
  window.dispatchEvent(new Event("storage"));
}

/** Gives every figure on the page the chosen skin colour. Rendered once, in the layout. */
export function FigureTone() {
  const tone = useTone();
  useEffect(() => { document.documentElement.style.setProperty("--skin", TONES[tone]); }, [tone]);
  return null;
}
