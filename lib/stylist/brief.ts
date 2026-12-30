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

/** Things worth taking that are not part of the outfit. Most useful first. */
export function takeAlong(weather: DayWeather | undefined, occasion: Occasion, pieces: Piece[]): string[] {
  const tips: string[] = [];
  if (weather) {
    if (weather.rainChance >= 45 && !weather.snow && !pieces.some((p) => p.waterproof && ["raincoat", "coat", "jacket"].includes(p.kind))) tips.push("an umbrella");
    if (weather.dressForC <= 3) tips.push("a hat", "gloves");
    if (weather.uv >= 6) tips.push("sunglasses and sunscreen");
  }
  if (occasion.pack) tips.push(`kit for ${named(occasion.pack, 40)}`);
  return tips.slice(0, 4);
}
