"use client";

import { useEffect } from "react";
import { TURNS, turnCookie, type TurningPage } from "@/lib/turns";

const save = (page: TurningPage, turn: number) => { document.cookie = `${turnCookie(page)}=${turn % TURNS}; path=/; max-age=2592000; samesite=lax`; };

/** Remembers which turn a page is on, and moves it along when someone leaves, so that coming back shows something else. */
export function Turn({ page, turn }: { page: TurningPage; turn: number }) {
  useEffect(() => { save(page, turn); return () => save(page, turn + 1); }, [page, turn]);
  return null;
}
