import { slotOf, type Kind } from "@/lib/wardrobe";
import type { DayContext } from "./engine";
import type { OccasionKey } from "./occasion";

export const REASONS = {
  dressy: "Too dressy",
  casual: "Too casual",
  warm: "Too warm",
  cold: "Too cold",
  clash: "These don't go together",
} as const;
export type Reason = keyof typeof REASONS | "item";
export const isReason = (v: unknown): v is Reason => v === "item" || (typeof v === "string" && Object.hasOwn(REASONS, v));

export const FELT = { great: "Great", fine: "Fine", off: "Not right" } as const;
export type Felt = keyof typeof FELT;
export const isFelt = (v: unknown): v is Felt => typeof v === "string" && Object.hasOwn(FELT, v);

export interface Turned { day: string; occasion: OccasionKey; garmentIds: string[]; reason: Reason; garmentId: string | null }

const clamp = (n: number, limit: number) => Math.max(-limit, Math.min(limit, n));

/**
 * Turns past rejections into adjustments. Each one nudges a little, so a single bad morning
 * does not change everything, and all are capped, so the weather and the calendar still lead.
 */
export function learn(
  turned: Turned[], day: string, occasion: OccasionKey, kindOf: (id: string) => Kind | undefined,
  worn: { garmentIds: string[]; felt: Felt | null }[] = [],
): { tempC: number; formality: number } & Required<Pick<DayContext, "disliked" | "clashes">> {
  const count = (reason: Reason, list = turned) => list.filter((t) => t.reason === reason).length;
  // Finding work outfits too dressy says nothing about dinner.
  const alike = turned.filter((t) => t.occasion === occasion);
  const disliked: Record<string, number> = {};
  const clashes: DayContext["clashes"] = [];
  const coreOf = (ids: string[]) => ids.filter((id) => {
    const kind = kindOf(id);
    return kind && ["top", "dress", "layer", "bottom"].includes(slotOf({ kind }));
  });
  // The newest answer about a combination counts, and only once, so a favorite does not take over.
  const felt = new Map(worn.flatMap((w) => (w.felt ? [[coreOf(w.garmentIds).sort().join(), w] as const] : [])));
  for (const w of felt.values()) {
    const ids = coreOf(w.garmentIds);
    if (ids.length && w.felt !== "fine") clashes.push({ ids, cost: w.felt === "great" ? -2 : 5 });
  }
  for (const t of turned) {
    if (t.reason === "item" && t.garmentId) disliked[t.garmentId] = Math.min(9, (disliked[t.garmentId] ?? 0) + 3);
    const core = coreOf(t.garmentIds);
    if (!core.length) continue;
    // Never offer the same thing again the same day, whatever the reason was.
    if (t.day === day) clashes.push({ ids: core, cost: 12 });
    else if (t.reason === "clash" && core.length > 1) clashes.push({ ids: core, cost: 5 });
  }
  return {
    // Too warm means dressing as if the day were warmer.
    tempC: clamp(count("warm") - count("cold"), 4),
    formality: clamp((count("casual", alike) - count("dressy", alike)) * 0.25, 1),
    disliked,
    clashes,
  };
}
