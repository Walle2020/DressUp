"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

const EVERY_MS = 6_000;
const FOR_MS = 15 * 60_000;

/** Photos live on the phone. This opens the same step there, and shows here what turns up. */
export function PhoneLink() {
  const router = useRouter();
  const [code, setCode] = useState<{ side: number; path: string }>();

  const show = async () => {
    const { encode } = await import("uqr");
    const { data, size } = encode(`${window.location.origin}/phone`, { border: 2 });
    setCode({ side: size, path: data.flatMap((row, y) => row.flatMap((dark, x) => (dark ? [`M${x} ${y}h1v1h-1z`] : []))).join("") });
  };

  const open = Boolean(code);
  useEffect(() => {
    if (!open) return;
    const until = Date.now() + FOR_MS;
    const timer = setInterval(() => {
      if (Date.now() > until) return clearInterval(timer);
      if (document.visibilityState === "visible") router.refresh();
    }, EVERY_MS);
    return () => clearInterval(timer);
  }, [open, router]);

  if (!code) return <button type="button" className="button quiet" onClick={show}>Use my phone</button>;
  return (
    <div className="scan" role="status">
      <svg viewBox={`0 0 ${code.side} ${code.side}`} shapeRendering="crispEdges" role="img" aria-label="Code that opens DressUp on your phone"><path d={code.path} /></svg>
      <p>Point your phone&apos;s camera at this and sign in with the same Google account. What it finds shows up here.</p>
    </div>
  );
}
