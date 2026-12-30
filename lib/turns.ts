export type TurningPage = "today" | "wardrobe" | "shop";
export const TURNS = 1_000_000;
export const turnCookie = (page: TurningPage) => `turn-${page}`;

/** `count` of a list, further along each round, and round again from the start. A shorter list comes in another order. */
export function deal<T>(list: T[], round: number, count: number): T[] {
  if (!list.length) return list;
  const start = (list.length > count ? round * count : round) % list.length;
  return [...list, ...list].slice(start, start + Math.min(count, list.length));
}
