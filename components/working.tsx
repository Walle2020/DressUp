"use client";

import { useEffect, useState } from "react";
import { lineAt, type Job } from "@/lib/hue";
import { Mascot } from "./mascot";

/** Hue keeping someone company while they wait. The real progress is written beside it, so this is not read aloud.
 * `seed` picks the first line. Anything drawn on the server has to pass one, so the browser starts from the same line. */
export function Working({ job, seed }: { job: Job; seed?: number }) {
  const [start] = useState(() => seed ?? Math.random());
  const [turn, setTurn] = useState(0);
  useEffect(() => {
    const next = setInterval(() => setTurn((t) => t + 1), 4500);
    return () => clearInterval(next);
  }, []);
  const { says, sky, wears } = lineAt(job, start, turn);
  return (
    <div className="tip working" aria-hidden="true">
      <p><span key={turn}>{says}</span></p>
      <Mascot sky={sky} wears={wears} />
    </div>
  );
}

/** The same, small enough for a bar or beside a sentence. */
export const HueAtWork = () => <span className="atwork" aria-hidden="true"><Mascot sky="mild" /></span>;
