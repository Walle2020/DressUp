export interface CalendarEvent {
  title: string;
  allDay: boolean;
  /** Local start time such as "14:30"; null for all-day events. */
  start: string | null;
}

export interface Occasion {
  formality: number;
  label: string;
  /** The event that changed the dress level, if one did. */
  because: string | null;
}

// Order matters only within a level; the highest matching level in the day wins.
const RULES: [RegExp, number][] = [
  [/\b(wedding|gala|black tie|funeral|memorial|opera)\b/i, 5],
  [/\b(interview|board|client|investors?|pitch|keynote|conference|court|ceremony|presentation)\b/i, 4],
  [/\b(dinner|date night|theat(?:re|er)|reception|cocktails?|church|temple|mosque|synagogue)\b/i, 3],
];

export function eventFormality(title: string): number | null {
  return RULES.find(([pattern]) => pattern.test(title))?.[1] ?? null;
}

export const isWeekend = (day: string) => [0, 6].includes(new Date(`${day}T12:00:00Z`).getUTCDay());

export function occasionFor(day: string, events: CalendarEvent[], workFormality: number): Occasion {
  const weekend = isWeekend(day);
  const base: Occasion = weekend
    ? { formality: Math.min(2, workFormality), label: "Weekend", because: null }
    : { formality: workFormality, label: "Workday", because: null };
  let result = base;
  for (const e of events) {
    const level = eventFormality(e.title);
    if (level !== null && level > result.formality) result = { ...base, formality: level, because: e.title };
  }
  return result;
}
