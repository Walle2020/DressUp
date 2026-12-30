"use client";

import { useCallback, useState, type ReactNode } from "react";

/** Shops take pictures down, and some emails point at a spacer or a banner instead of the product. */
const unusable = ({ naturalWidth: w, naturalHeight: h }: HTMLImageElement) => Math.min(w, h) < 40 || Math.max(w / h, h / w) > 3;

/** A garment's picture, or `children` as a stand-in when there is nothing to show. */
export function Photo({ src, alt, cut, children }: { src: string; alt: string; cut?: boolean; children: ReactNode }) {
  const [bad, setBad] = useState<string>();
  // It may have loaded or failed before React was listening.
  const ref = useCallback((img: HTMLImageElement | null) => {
    if (img?.complete && img.currentSrc && unusable(img)) setBad(src);
  }, [src]);
  if (bad === src) return children;
  // Receipt images live on shops' servers, so they bypass next/image and send no referrer.
  // eslint-disable-next-line @next/next/no-img-element
  return <img ref={ref} className={cut ? "garment-cut" : "garment-photo"} src={src} alt={alt} loading="lazy" referrerPolicy="no-referrer" onError={() => setBad(src)} onLoad={(e) => { if (unusable(e.currentTarget)) setBad(src); }} />;
}
