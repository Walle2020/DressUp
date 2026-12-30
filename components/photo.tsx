"use client";

import { useCallback, useState, useSyncExternalStore, type ReactNode } from "react";

/** Shops take pictures down, and some emails point at a spacer or a banner instead of the product. */
const unusable = ({ naturalWidth: w, naturalHeight: h }: HTMLImageElement) => Math.min(w, h) < 40 || Math.max(w / h, h / w) > 3;

/** Pictures that turned out not to show, so that better ones can be made (`components/studio.tsx`). */
export const badPictures = new Set<string>();
const listeners = new Set<() => void>();
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
export const useBadPictures = () => useSyncExternalStore(subscribe, () => badPictures.size, () => 0);

/** A garment's picture, or `children` as a stand-in when there is nothing to show. */
export function Photo({ src, alt, cut, children }: { src: string; alt: string; cut?: boolean; children: ReactNode }) {
  const [bad, setBadSrc] = useState<string>();
  const setBad = useCallback((src: string) => {
    setBadSrc(src);
    if (badPictures.has(src)) return;
    badPictures.add(src);
    listeners.forEach((l) => l());
  }, []);
  // It may have loaded or failed before React was listening.
  const ref = useCallback((img: HTMLImageElement | null) => {
    if (img?.complete && img.currentSrc && unusable(img)) setBad(src);
  }, [src, setBad]);
  if (bad === src) return children;
  // Receipt images live on shops' servers, so they bypass next/image and send no referrer.
  // eslint-disable-next-line @next/next/no-img-element
  return <img ref={ref} className={cut ? "garment-cut" : "garment-photo"} src={src} alt={alt} loading="lazy" referrerPolicy="no-referrer" onError={() => setBad(src)} onLoad={(e) => { if (unusable(e.currentTarget)) setBad(src); }} />;
}
