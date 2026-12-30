import type { Piece } from "@/lib/wardrobe";
import type { CalendarEvent, Occasion } from "./occasion";
import type { DayWeather } from "./weather";

export type Sky = "freezing" | "cold" | "mild" | "warm" | "hot" | "wet";

export function skyOf(weather: DayWeather | undefined): Sky {
  if (!weather) return "mild";
  if (weather.dressForC <= 2) return "freezing";
  if (weather.rainChance >= 60) return "wet";
  if (weather.dressForC < 12) return "cold";
  if (weather.dressForC < 20) return "mild";
  return weather.dressForC < 26 ? "warm" : "hot";
}

const FEELS: Record<Sky, string> = { freezing: "Freezing", cold: "Cold", mild: "Mild", warm: "Warm", hot: "Hot", wet: "Mild" };
// Titles are quoted as written: they often start with a name.
const named = (e: CalendarEvent, max: number) => `“${e.title.slice(0, max)}”${e.start ? ` at ${e.start}` : ""}`;

export const planOf = (occasion: Occasion): string => ({
  work: "a workday", home: "a day working from home", relaxed: "a day off", dinner: "a dinner out",
  formal: "a formal event", active: "an active day", travel: "a travel day",
}[occasion.key]);

/** The day in one line, such as "Cold and wet, with “Client pitch” at 13:00". */
export function headline(weather: DayWeather | undefined, occasion: Occasion): string {
  const event = occasion.because && !occasion.because.allDay
    ? named(occasion.because, 60)
    : null;
  const plan = planOf(occasion);
  if (!weather) return event ? `Dressing for ${event}` : `Dressing for ${plan}`;
  let feel = FEELS[skyOf({ ...weather, rainChance: 0 })];
  if (weather.snow) feel += " and snowy";
  else if (weather.rainChance >= 45) feel += " and wet";
  else if (weather.windKmh >= 40) feel += " and windy";
  return event ? `${feel}, with ${event}` : `${feel}, for ${plan}`;
}

export type Wearable = "hat" | "gloves" | "umbrella" | "sunglasses" | "bag";

/** What to take today, said the way a friend would, and what the mascot wears to show it. Null when there is no forecast to go by. */
export function tipFor(weather: DayWeather | undefined, occasion: Occasion, pieces: Piece[] = []): { text: string; wears: Wearable[] } | null {
  const take: string[] = [];
  const wears: Wearable[] = [];
  let lead = "";
  const add = (opening: string, thing: string, ...worn: Wearable[]) => { lead ||= opening; take.push(thing); wears.push(...worn); };
  if (weather) {
    if (weather.dressForC <= 3) {
      add(weather.snow ? "Snow today." : "Brr, it's cold out there.", "a hat", "hat");
      add("", "gloves", "gloves");
    }
    const shell = pieces.some((p) => p.waterproof && ["raincoat", "coat", "jacket"].includes(p.kind));
    if (weather.rainChance >= 45 && !weather.snow && !shell) {
      // An umbrella is no use in a gale.
      if (weather.windKmh >= 40) add("Wet and windy.", "something with a hood");
      else add("Rain is on its way.", "an umbrella", "umbrella");
    }
    if (weather.uv >= 6) add("Strong sun today.", "sunglasses and sunscreen", "sunglasses");
  }
  if (occasion.pack) add("One thing before you go.", `your kit for ${named(occasion.pack, 40)}`, "bag");
  // The bag would cover what it wears on its back, and one prop too many hides the animal.
  if (take.length) return { text: `${lead} Take ${new Intl.ListFormat("en").format(take)}.`, wears: wears.filter((w) => w !== "bag" || wears.length === 1) };
  if (!weather) return null;
  if (weather.highC - weather.lowC >= 11) return { text: "It starts cool and warms up. Wear a layer you can take off.", wears };
  if (weather.windKmh >= 40) return { text: "Hold on to your hat, it's windy today.", wears: ["hat"] };
  return { text: "No umbrella, no gloves. Just pick an outfit and go.", wears };
}
