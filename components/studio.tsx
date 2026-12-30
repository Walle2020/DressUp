"use client";

import { useRouter } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";
import { HueAtWork } from "@/components/working";
import { inFront } from "@/lib/in-front";
import type { StudioResult } from "@/lib/studio";
import { uncuttable, useCutting } from "./cutouts";
import { badPictures, useBadPictures } from "./photo";

/** `as` is how it was described, so a changed garment counts as new. `src` is a shop's picture, which only needs replacing if it does not show. `uncut` is waiting to be cut out of the owner's photo first. */
export interface Unpictured { id: string; src: string | null; uncut: boolean; as: string }

const AT_ONCE = 3;
const queue: string[] = [];
const seen = new Set<string>();
let busy = false;
let state: { left: number; error?: string } = { left: 0 };
const IDLE = state;
const listeners = new Set<() => void>();
const tell = (next: typeof state) => { state = next; listeners.forEach((l) => l()); };
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

async function work(refresh: () => void) {
  let made = 0;
  let error: string | undefined;
  let going = 0;
  const one = async () => {
    for (let id = queue.shift(); id && !error; id = queue.shift()) {
      going++;
      await inFront();
      const res = await fetch(`/api/picture/${encodeURIComponent(id)}`, { method: "POST" }).catch(() => null);
      const body = (await res?.json().catch(() => null)) as StudioResult | null;
      going--;
      if (body && "error" in body) error = body.error;
      // A few at a time, so the page is not redrawn for every one.
      else if (body?.made && ++made % 4 === 0) refresh();
      tell({ left: queue.length + going, error });
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, one));
  if (made % 4) refresh();
  return error;
}

/** Has a realistic picture made of each garment that would otherwise be a drawing. Each is made once and kept. */
export function Studio({ items, quiet }: { items: Unpictured[]; quiet?: boolean }) {
  const router = useRouter();
  const cutting = useCutting();
  const bad = useBadPictures();
  const { left, error } = useSyncExternalStore(subscribe, () => state, () => IDLE);
  useEffect(() => {
    for (const { id, src, uncut, as } of items) {
      if (seen.has(id + as) || (src ? !badPictures.has(src) : uncut && !uncuttable.has(id))) continue;
      seen.add(id + as);
      queue.push(id);
    }
    if (!queue.length) return;
    tell({ ...state, left: Math.max(state.left, queue.length) });
    if (busy) return;
    busy = true;
    void work(() => router.refresh()).then((stopped) => { busy = false; queue.length = 0; tell({ left: 0, error: stopped }); });
  }, [items, cutting, bad, router]);
  if (quiet) return null;
  if (left) return <p className="tidying" role="status"><HueAtWork />Taking proper pictures of your clothes. {left} to go.</p>;
  return error ? <p className="small" role="status">{error}</p> : null;
}
