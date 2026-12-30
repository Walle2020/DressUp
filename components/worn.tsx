"use client";

import { useEffect, useState, type ReactNode } from "react";
import type { LookResult } from "@/lib/look";

type Shown = { src?: string; error?: string };

/** The outfit on a person. Until that picture is ready, or if it cannot be made, `children` is the drawing. */
export function Worn({ ids, ready, label, children }: { ids: string[]; ready?: string; label: string; children: ReactNode }) {
  const [{ src, error }, setShown] = useState<Shown>({ src: ready });
  const [loaded, setLoaded] = useState(false);
  const wanted = ids.join();

  useEffect(() => {
    if (ready) return;
    let here = true;
    (async () => {
      // Another tab may be making it already, so ask again for as long as that could take.
      for (let i = 0; i < 20 && here; i++) {
        const result: LookResult = await fetch("/api/look", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(wanted.split(",")) })
          .then((r) => r.json())
          .catch(() => ({ error: "A realistic picture could not be made just now." }));
        if (!here) return;
        if ("url" in result) return setShown({ src: result.url });
        if ("error" in result) return setShown({ error: result.error });
        await new Promise((r) => setTimeout(r, 5000));
      }
      if (here) setShown({ error: "A realistic picture could not be made just now." });
    })();
    return () => { here = false; };
  }, [wanted, ready]);

  return (
    <figure className="wearing" data-loaded={loaded}>
      <div aria-hidden={loaded}>{children}</div>
      {src && (
        // Already small, and private to its owner, so it bypasses next/image.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt={label} ref={(img) => { if (img?.complete && img.naturalWidth) setLoaded(true); }} onLoad={() => setLoaded(true)} onError={() => setShown({ error: "A realistic picture could not be made just now." })} />
      )}
      <figcaption role="status">{loaded ? "Made by AI. Details can differ." : error ?? "Making a realistic picture"}</figcaption>
    </figure>
  );
}
