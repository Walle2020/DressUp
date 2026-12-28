import Link from "next/link";
import { chooseOutfit, clearOutfit, loadSample } from "./actions";
import { ActionButton, TimezoneSync } from "@/components/client";
import { GarmentArt } from "@/components/garment-art";
import { requireUser } from "@/lib/auth";
import { getGarments, getProfile, getWears } from "@/lib/data";
import { addDays, daysBetween, format, isDay, today } from "@/lib/dates";
import type { Garment } from "@/lib/db/schema";
import { googleConfigured } from "@/lib/env";
import { eventsOn, googleConnected, GoogleAccessError } from "@/lib/google";
import { explain, GOOD_ENOUGH, suggest, type DayContext } from "@/lib/stylist/engine";
import { isWeekend, occasionFor, type CalendarEvent } from "@/lib/stylist/occasion";
import { getForecast } from "@/lib/stylist/weather";
import { FORMALITY_LABELS, slotOf, type Slot } from "@/lib/wardrobe";

const HANG_ORDER: Slot[] = ["outer", "layer", "top", "dress", "bottom", "shoes", "accessory"];

function Rail({ garments }: { garments: Garment[] }) {
  const sorted = [...garments].sort((a, b) => HANG_ORDER.indexOf(slotOf(a)) - HANG_ORDER.indexOf(slotOf(b)));
  return (
    <ul className="rail">
      {sorted.map((g) => (
        <li key={g.id}>
          <GarmentArt {...g} />
          <Link href={`/wardrobe/${g.id}`}>{g.name}</Link>
        </li>
      ))}
    </ul>
  );
}

async function calendar(day: string, timezone: string): Promise<{ events: CalendarEvent[]; note?: string }> {
  if (!googleConfigured || !(await googleConnected())) return { events: [] };
  try {
    return { events: await eventsOn(day, timezone) };
  } catch (error) {
    console.error("Calendar failed", error);
    return {
      events: [],
      note: error instanceof GoogleAccessError ? "Calendar access has expired. Connect Google again in Settings." : "Your calendar is not responding, so meetings are not counted.",
    };
  }
}

export default async function Outfits({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requireUser();
  const query = await searchParams;
  const profile = await getProfile(user.id);
  const now = today(profile.timezone);
  const week = Array.from({ length: 7 }, (_, i) => addDays(now, i));
  const day = isDay(query.day) && week.includes(query.day) ? query.day : now;
  const more = Math.min(5, Math.max(0, Math.floor(Number(query.more)) || 0));

  const [garments, wears, forecast, { events, note }] = await Promise.all([
    getGarments(user.id),
    getWears(user.id, addDays(now, -90)),
    profile.latitude != null && profile.longitude != null ? getForecast(profile.latitude, profile.longitude, profile.timezone) : null,
    calendar(day, profile.timezone),
  ]);
  const owned = garments.filter((g) => g.status === "owned");
  const waiting = garments.length - owned.length;
  const weather = forecast?.get(day);
  const occasion = occasionFor(day, events, profile.workFormality);
  const ctx: DayContext = {
    tempC: weather?.dressForC ?? 18,
    rain: (weather?.rainChance ?? 0) >= 45,
    formality: occasion.formality,
  };
  const degrees = (c: number) => `${Math.round(profile.units === "F" ? c * 1.8 + 32 : c)}°`;
  const dayName = day === now ? "today" : format(day, { weekday: "long" });

  const history = wears.map((w) => ({ daysAgo: daysBetween(w.day, day), garmentIds: w.garmentIds }));
  const byId = new Map(owned.map((g) => [g.id, g]));
  const chosen = (wears.find((w) => w.day === day)?.garmentIds ?? []).flatMap((id) => byId.get(id) ?? []);
  const all = suggest(owned, ctx, history, (more + 1) * 2);
  const options = all.slice(more * 2);

  return (
    <>
      {!profile.city && profile.timezone === "UTC" && <TimezoneSync />}
      <nav className="tape" aria-label="Day">
        {week.map((d) => (
          <Link key={d} href={d === now ? "/" : `/?day=${d}`} aria-current={d === day ? "date" : undefined} className={isWeekend(d) ? "weekend" : undefined}>
            <span>{d === now ? "Today" : format(d, { weekday: "short" })}</span>
            <strong>{format(d, { day: "numeric" })}</strong>
            <span>{forecast?.get(d) ? degrees(forecast.get(d)!.highC) : ""}</span>
          </Link>
        ))}
      </nav>

      <section className="brief">
        <h1>What to wear {dayName}</h1>
        <p>
          {weather
            ? `Feels like ${degrees(weather.lowC)} to ${degrees(weather.highC)} in ${profile.city!.split(",")[0]}, with a ${weather.rainChance}% chance of rain. `
            : profile.city
              ? `The forecast is unavailable, so these assume a dry, mild day (${degrees(18)}). `
              : <>These assume a dry, mild day ({degrees(18)}). <Link href="/settings">Set your city</Link> to use the real forecast. </>}
          {occasion.because
            ? `Dressing up for “${occasion.because}”.`
            : `${occasion.label}, so aiming for ${FORMALITY_LABELS[occasion.formality].toLowerCase()}.`}
        </p>
        {events.length > 0 && (
          <ul className="events">
            {events.slice(0, 5).map((e, i) => <li key={i}>{e.start && <time>{e.start}</time>} {e.title}</li>)}
            {events.length > 5 && <li>and {events.length - 5} more</li>}
          </ul>
        )}
        {note && <p className="error">{note}</p>}
        {waiting > 0 && <p><Link href="/wardrobe">{waiting} imported {waiting === 1 ? "item needs" : "items need"} your review</Link> before they can be suggested.</p>}
      </section>

      {chosen.length > 0 ? (
        <article className="outfit">
          <h2>Your outfit for {dayName}</h2>
          <Rail garments={chosen} />
          <div className="row"><ActionButton className="button quiet" action={clearOutfit.bind(null, day)}>Choose something else</ActionButton></div>
        </article>
      ) : all.length === 0 ? (
        <div className="empty">
          <h2>{garments.length ? "Not enough clothes for an outfit yet" : "Your wardrobe is empty"}</h2>
          <p>DressUp needs at least one top and one bottom, or a dress.</p>
          <div className="row">
            <Link className="button" href="/wardrobe/add">Add clothes</Link>
            {!garments.length && <ActionButton className="button quiet" action={loadSample}>Use a sample wardrobe</ActionButton>}
          </div>
        </div>
      ) : (
        <>
          {options.length === 0 && <p>That is every distinct outfit for this day. <Link href={day === now ? "/" : `/?day=${day}`}>Back to the best two</Link></p>}
          {options.map((o, i) => (
            <article className="outfit" key={o.pieces.map((p) => p.id).join()}>
              <h2>{more === 0 ? (i === 0 ? "Best match" : "Something different") : `Option ${more * 2 + i + 1}`}</h2>
              <Rail garments={o.pieces.map((p) => byId.get(p.id)!)} />
              <ul className="reasons">
                {o.score < GOOD_ENOUGH && <li>A compromise: your wardrobe has no strong match for this day. <Link href="/gaps">See what is missing</Link></li>}
                {explain(o, ctx, history).map((r) => <li key={r}>{r}</li>)}
              </ul>
              <div className="row"><ActionButton action={chooseOutfit.bind(null, day, o.pieces.map((p) => p.id))}>Wear this</ActionButton></div>
            </article>
          ))}
          {options.length === 2 && more < 5 && <p><Link href={`/?day=${day}&more=${more + 1}`} scroll={false}>Show two more</Link></p>}
        </>
      )}
    </>
  );
}
