import type { Kind } from "@/lib/wardrobe";

export interface CalendarEvent {
  title: string;
  allDay: boolean;
  /** Local start time such as "14:30"; null for all-day events. */
  start: string | null;
}

/** Kinds of day someone can choose, or that the calendar can imply. */
export const OCCASIONS = {
  work: { label: "Work" },
  home: { label: "Working from home" },
  relaxed: { label: "Day off" },
  dinner: { label: "Dinner or a date" },
  formal: { label: "Formal event" },
  active: { label: "Active" },
  travel: { label: "Travelling" },
} as const;
export type OccasionKey = keyof typeof OCCASIONS;
export const isOccasion = (v: unknown): v is OccasionKey => typeof v === "string" && Object.hasOwn(OCCASIONS, v);

export interface Occasion {
  key: OccasionKey;
  formality: number;
  /** The event that shaped the day, if one did. */
  because: CalendarEvent | null;
  /** Exercise on a day that is mostly something else: worth packing for, not dressing for. */
  pack: CalendarEvent | null;
  avoid?: Partial<Record<Kind, number>>;
}

// The highest matching level in the day wins.
const DRESSY: [RegExp, number][] = [
  [/\b(wedding|gala|black tie|funeral|memorial|opera)\b/i, 5],
  [/\b(interview|board|client|investors?|pitch|keynote|conference|court|ceremony|presentation)\b/i, 4],
  [/\b(dinner|date night|theat(?:re|er)|reception|cocktails?|church|temple|mosque|synagogue)\b/i, 3],
];
const ACTIVE = /\b(gym|workout|run|running|yoga|pilates|hik(?:e|ing)|tennis|padel|climbing|cycling|football|soccer|basketball|golf|training session)\b/i;
const TRAVEL = /\b(flight|fly to|airport|train to|road trip|drive to)\b/i;
const HOME = /\b(wfh|work(?:ing)? from home|remote day)\b/i;
const OFF = /\b(holiday|vacation|day off|annual leave|pto|ooo|out of office)\b/i;

export function eventFormality(title: string): number | null {
  return DRESSY.find(([pattern]) => pattern.test(title))?.[1] ?? null;
}

export const isWeekend = (day: string) => [0, 6].includes(new Date(`${day}T12:00:00Z`).getUTCDay());

const AVOID: Partial<Record<OccasionKey, Partial<Record<Kind, number>>>> = {
  active: { jeans: 4, trousers: 2.5, skirt: 5, dress: 5, shirt: 3, blouse: 4, blazer: 8, cardigan: 2, coat: 3, shoes: 9, sandals: 3, boots: 1 },
  travel: { shoes: 2, blazer: 1.5, skirt: 1, sandals: 1.5 },
  home: { shoes: 2, blazer: 1.5 },
};

export function occasionFor(day: string, events: CalendarEvent[], workFormality: number, chosen?: OccasionKey): Occasion {
  const find = (pattern: RegExp) => events.find((e) => pattern.test(e.title)) ?? null;
  const active = find(ACTIVE);
  const travel = find(TRAVEL);
  const off = find(OFF);
  const home = find(HOME);

  let key: OccasionKey = chosen ?? "work";
  let because: CalendarEvent | null = null;
  if (!chosen) {
    if (off || isWeekend(day)) [key, because] = active ? ["active", active] : ["relaxed", off];
    else if (home) [key, because] = ["home", home];
    if (travel) [key, because] = ["travel", travel];
  }

  let formality = {
    work: workFormality,
    home: Math.min(2, workFormality),
    relaxed: Math.min(2, workFormality),
    dinner: 3.3,
    formal: 5,
    active: 1,
    travel: 2,
  }[key];

  // Someone who picks the kind of day has already taken their calendar into account.
  if (!chosen) {
    for (const e of events) {
      const level = eventFormality(e.title);
      if (level !== null && level > formality) {
        formality = level;
        because = e;
        if (key !== "work") key = level >= 5 ? "formal" : level === 3 ? "dinner" : "work";
        else if (level >= 5) key = "formal";
      }
    }
  }
  return { key, formality, because, pack: key !== "active" ? active : null, avoid: AVOID[key] };
}
