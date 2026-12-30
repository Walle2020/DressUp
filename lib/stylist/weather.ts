import type { Profile } from "@/lib/db/schema";
import { today } from "@/lib/dates";
import { RUNS_SHIFT } from "@/lib/person";

export interface DayWeather {
  highC: number;
  lowC: number;
  rainChance: number;
  snow: boolean;
  windKmh: number;
  uv: number;
  /** Feels-like temperature to dress for: closer to the day's high, since most people are out in daytime. */
  dressForC: number;
}

export interface Place {
  city: string;
  latitude: number;
  longitude: number;
  timezone: string;
  country: string | null;
}

interface ForecastJson {
  daily?: {
    time: string[];
    apparent_temperature_max: (number | null)[];
    apparent_temperature_min: (number | null)[];
    precipitation_probability_max: (number | null)[];
    snowfall_sum?: (number | null)[];
    wind_speed_10m_max?: (number | null)[];
    uv_index_max?: (number | null)[];
  };
}

export function parseForecast(json: ForecastJson): Map<string, DayWeather> {
  const days = new Map<string, DayWeather>();
  json.daily?.time.forEach((day, i) => {
    const highC = json.daily!.apparent_temperature_max[i];
    const lowC = json.daily!.apparent_temperature_min[i];
    if (highC == null || lowC == null) return;
    days.set(day, {
      highC,
      lowC,
      rainChance: json.daily!.precipitation_probability_max[i] ?? 0,
      snow: (json.daily!.snowfall_sum?.[i] ?? 0) >= 1,
      windKmh: json.daily!.wind_speed_10m_max?.[i] ?? 0,
      uv: json.daily!.uv_index_max?.[i] ?? 0,
      dressForC: highC * 0.7 + lowC * 0.3,
    });
  });
  return days;
}

/** Returns null when the forecast is unavailable, so the page can say so instead of guessing silently. */
export async function getForecast(latitude: number, longitude: number, timezone: string) {
  const params = new URLSearchParams({
    latitude: latitude.toFixed(2),
    longitude: longitude.toFixed(2),
    timezone,
    forecast_days: "8",
    daily: "apparent_temperature_max,apparent_temperature_min,precipitation_probability_max,snowfall_sum,wind_speed_10m_max,uv_index_max",
  });
  try {
    const res = await fetch(`https://api.open-meteo.com/v1/forecast?${params}`, {
      next: { revalidate: 1800 },
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) throw new Error(`Forecast returned ${res.status}`);
    return parseForecast(await res.json());
  } catch (error) {
    console.error("Forecast failed", error);
    return null;
  }
}

/** What to dress the figure for. Without a forecast it is a cold day, which has the most layers to show. */
export async function weatherFor({ latitude, longitude, timezone, runs }: Pick<Profile, "latitude" | "longitude" | "timezone" | "runs">) {
  const now = latitude != null && longitude != null ? (await getForecast(latitude, longitude, timezone))?.get(today(timezone)) : undefined;
  return { tempC: now ? now.dressForC + RUNS_SHIFT[runs] : 5, rain: (now?.rainChance ?? 0) >= 45, snow: now?.snow };
}

export async function findPlace(query: string): Promise<Place | null> {
  const params = new URLSearchParams({ name: query, count: "1", language: "en" });
  const res = await fetch(`https://geocoding-api.open-meteo.com/v1/search?${params}`, { signal: AbortSignal.timeout(5000) });
  if (!res.ok) throw new Error(`City search returned ${res.status}`);
  const hit = (await res.json()).results?.[0];
  if (!hit) return null;
  return {
    city: [hit.name, hit.admin1 !== hit.name && hit.admin1, hit.country_code].filter(Boolean).join(", "),
    latitude: hit.latitude,
    longitude: hit.longitude,
    timezone: hit.timezone ?? "UTC",
    country: hit.country_code ?? null,
  };
}
