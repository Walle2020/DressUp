import Link from "next/link";
import { chooseOutfit, clearOutfit, loadSample, turnDown } from "./actions";
import { ActionButton, NotForMe, TimezoneSync } from "@/components/client";
import { Look } from "@/components/look";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getGarments, getProfile, getVerdicts, getWears } from "@/lib/data";
import { addDays, daysBetween, format, isDay, today } from "@/lib/dates";
import { googleConfigured } from "@/lib/env";
import { eventsOn, googleConnected, GoogleAccessError } from "@/lib/google";
import { explain, GOOD_ENOUGH, suggest, type DayContext } from "@/lib/stylist/engine";
import { RUNS_SHIFT } from "@/lib/person";
import { headline, skyOf, takeAlong } from "@/lib/stylist/brief";
import { learn } from "@/lib/stylist/learn";
import { isOccasion, occasionFor, OCCASIONS, type CalendarEvent } from "@/lib/stylist/occasion";
import { getForecast } from "@/lib/stylist/weather";
import { FORMALITY_LABELS } from "@/lib/wardrobe";

async function calendar(day: string, timezone: string): Promise<{ events: CalendarEvent[]; note?: string }> {
  if (!googleConfigured || !(await googleConnected("googlecalendar"))) return { events: [] };
  try {
    return { events: await eventsOn(day, timezone) };
  } catch (error) {
    console.error("Calendar failed", error);
    return {
      events: [],
      note: error instanceof GoogleAccessError ? "Calendar access has expired. Connect Google again under You." : "Your calendar is not responding, so meetings are not counted.",
    };
  }
}

export default async function Outfits({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requireUser();
  const query = await searchParams;
  const profile = await getProfile(user.id);
  if (!profile.onboarded) redirect("/start");
  const now = today(profile.timezone);
  const week = Array.from({ length: 7 }, (_, i) => addDays(now, i));
  const day = isDay(query.day) && week.includes(query.day) ? query.day : now;
  const more = Math.min(5, Math.max(0, Math.floor(Number(query.more)) || 0));

  const [garments, wears, verdicts, forecast, { events, note }] = await Promise.all([
    getGarments(user.id),
    getWears(user.id, addDays(now, -90)),
    getVerdicts(user.id, addDays(now, -120)),
    profile.latitude != null && profile.longitude != null ? getForecast(profile.latitude, profile.longitude, profile.timezone) : null,
    calendar(day, profile.timezone),
  ]);
  const owned = garments.filter((g) => g.status === "owned");
  const waiting = garments.length - owned.length;
  const weather = forecast?.get(day);
  const plan = isOccasion(query.for) ? query.for : undefined;
  const occasion = occasionFor(day, events, profile.workFormality, plan);
  const byId = new Map(owned.map((g) => [g.id, g]));
  const learned = learn(verdicts, day, occasion.key, (id) => byId.get(id)?.kind);
  // Style shows on days without a dress code. Work and events set their own.
  const leisure = ["relaxed", "home", "travel", "dinner"].includes(occasion.key);
  const lean = !leisure ? 0 : profile.style === "classic" ? 0.5 : profile.style === "relaxed" || profile.style === "sporty" ? -0.5 : 0;
  const ctx: DayContext = {
    tempC: (weather?.dressForC ?? 18) + RUNS_SHIFT[profile.runs] + learned.tempC,
    rain: (weather?.rainChance ?? 0) >= 45,
    snow: weather?.snow,
    formality: Math.min(5, Math.max(1, occasion.formality + lean + learned.formality)),
    colorful: profile.style === "bold",
    disliked: learned.disliked,
    clashes: learned.clashes,
    avoid: occasion.avoid,
  };
  const degrees = (c: number) => `${Math.round(profile.units === "F" ? c * 1.8 + 32 : c)}°`;
  const href = (to: { day?: string; plan?: string; more?: number }) => {
    const q = new URLSearchParams();
    const d = to.day ?? day;
    if (d !== now) q.set("day", d);
    if (to.plan) q.set("for", to.plan);
    if (to.more) q.set("more", String(to.more));
    return q.size ? `/?${q}` : "/";
  };

  const dayName = day === now ? "today" : format(day, { weekday: "long" });

  const history = wears.map((w) => ({ daysAgo: daysBetween(w.day, day), garmentIds: w.garmentIds }));
  const chosen = (wears.find((w) => w.day === day)?.garmentIds ?? []).flatMap((id) => byId.get(id) ?? []);
  const all = suggest(owned, ctx, history, (more + 1) * 2);
  const options = all.slice(more * 2);
  const tips = (pieces: Parameters<typeof takeAlong>[2]) => {
    const take = takeAlong(weather, occasion, pieces);
    return take.length > 0 && <p>Take {new Intl.ListFormat("en").format(take)}.</p>;
  };

  return (
    <>
      {!profile.city && profile.timezone === "UTC" && <TimezoneSync />}
      <div className={`day sky-${skyOf(weather)}`}>
        <div className="wide">
          <nav className="week" aria-label="Day">
            {week.map((d) => (
              <Link key={d} href={href({ day: d })} aria-current={d === day ? "date" : undefined}>
                <span>{d === now ? "Today" : format(d, { weekday: "short" })}</span>
                <strong>{format(d, { day: "numeric" })}</strong>
                <span>{forecast?.get(d) ? degrees(forecast.get(d)!.highC) : "\u00a0"}</span>
              </Link>
            ))}
          </nav>

          <section className="brief">
            <h1>{headline(weather, occasion)}</h1>
            <p>
              {weather
                ? `Feels like ${degrees(weather.lowC)} to ${degrees(weather.highC)} in ${profile.city!.split(",")[0]}, ${weather.rainChance}% chance of ${weather.snow ? "snow" : "rain"}. `
                : profile.city
                  ? `The forecast is unavailable, so these assume a dry, mild day (${degrees(18)}). `
                  : <>These assume a dry, mild day ({degrees(18)}). <Link href="/you">Add your city</Link> to use the real forecast. </>}
              Aiming for {FORMALITY_LABELS[Math.min(5, Math.round(occasion.formality))].toLowerCase()}.
            </p>
            {note && <p className="error">{note}</p>}
            {waiting > 0 && <p><Link href="/wardrobe/review">{waiting} imported {waiting === 1 ? "item needs" : "items need"} your review</Link> before outfits can use {waiting === 1 ? "it" : "them"}.</p>}
            <nav className="chips" aria-label="Kind of day">
              {Object.entries(OCCASIONS).map(([key, o]) => (
                <Link key={key} href={href({ plan: key })} scroll={false} aria-current={occasion.key === key ? "true" : undefined}>{o.label}</Link>
              ))}
            </nav>
          </section>

          {chosen.length > 0 ? (
            <div className="looks">
              <Look title={`Your outfit for ${dayName}`} garments={chosen} actions={<ActionButton className="button quiet" action={clearOutfit.bind(null, day)}>Choose something else</ActionButton>}>
                {tips(chosen)}
              </Look>
            </div>
          ) : options.length > 0 && (
            <div className="looks">
              {options.map((o, i) => (
                <Look key={o.pieces.map((p) => p.id).join()} title={more ? `Option ${more * 2 + i + 1}` : i ? "Something different" : "Best match"} garments={o.pieces.map((p) => byId.get(p.id)!)} actions={
                  <>
                    <ActionButton action={chooseOutfit.bind(null, day, o.pieces.map((p) => p.id))}>Wear this</ActionButton>
                    <NotForMe pieces={o.pieces.map(({ id, name }) => ({ id, name }))} action={turnDown.bind(null, day, occasion.key, o.pieces.map((p) => p.id))} />
                  </>
                }>
                  <ul className="reasons">
                    {o.score < GOOD_ENOUGH && <li>A compromise: your wardrobe has no strong match for this day. <Link href="/shop">See what would help</Link></li>}
                    {explain(o, ctx, history).map((r) => <li key={r}>{r}</li>)}
                  </ul>
                  {tips(o.pieces)}
                </Look>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="wide">
        {!chosen.length && all.length === 0 && (
          <div className="empty">
            <h2>{garments.length ? "Not enough clothes for an outfit yet" : "Your wardrobe is empty"}</h2>
            <p>DressUp needs at least one top and one bottom, or a dress.</p>
            <div className="row">
              <Link className="button" href="/wardrobe/add">Add clothes</Link>
              {!garments.length && <ActionButton className="button quiet" action={loadSample}>Use a sample wardrobe</ActionButton>}
            </div>
          </div>
        )}
        {!chosen.length && all.length > 0 && (
          options.length === 2 && more < 5
            ? <p><Link href={href({ plan, more: more + 1 })} scroll={false}>Show two more</Link></p>
            : <p>{options.length ? "" : "That is every distinct outfit for this day. "}<Link href={href({ plan })}>Back to the best two</Link></p>
        )}
      </div>
    </>
  );
}
