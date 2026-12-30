"use client";

import { useEffect, useRef, useState } from "react";
import type { Remark } from "@/lib/stylist/remarks";
import { Mascot } from "./mascot";

/** Hue with something to say. Tapping him brings the next line and turns him another colour. His eye follows the pointer. */
export function Hue({ lines }: { lines: Remark[] }) {
  const [turn, setTurn] = useState(0);
  const box = useRef<HTMLElement>(null);
  const more = lines.length > 1;
  const next = () => { if (more) setTurn((t) => t + 1); };

  useEffect(() => {
    if (!window.matchMedia("(pointer: fine) and (prefers-reduced-motion: no-preference)").matches) return;
    let frame = 0;
    const look = (e: PointerEvent) => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const at = box.current?.querySelector(".mascot .eye")?.getBoundingClientRect();
        if (!at) return;
        const [x, y] = [e.clientX - at.left - at.width / 2, e.clientY - at.top - at.height / 2];
        const far = Math.hypot(x, y) || 1;
        const reach = Math.min(2.2, far / 40);
        box.current!.style.setProperty("--look", `translate(${((x / far) * reach).toFixed(2)}px, ${((y / far) * reach).toFixed(2)}px)`);
      });
    };
    window.addEventListener("pointermove", look, { passive: true });
    return () => { cancelAnimationFrame(frame); window.removeEventListener("pointermove", look); };
  }, []);

  const line = lines[turn % lines.length];
  if (!line) return null;
  const drawing = <Mascot sky={line.sky ?? "mild"} tint={line.tint} wears={line.wears} />;
  return (
    <aside ref={box} className="tip hue" aria-label="Hue the chameleon" data-hop={turn ? turn % 2 : undefined}>
      <p aria-live="polite" onClick={next}><span key={turn}>{line.says}</span>{more && turn === 0 && <small aria-hidden="true">Tap me for more</small>}</p>
      {more ? <button type="button" onClick={next} aria-label="Hear something else from Hue">{drawing}</button> : drawing}
    </aside>
  );
}
