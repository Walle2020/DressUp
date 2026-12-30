import Link from "next/link";
import { clearOutfit, turnDown } from "../actions";
import { after } from "next/server";
import { ActionButton, CityForm, NotForMe, TimezoneSync } from "@/components/client";
import { Diary, Progress, Swatches } from "@/components/diary";
import { Dressed, WearButton } from "@/components/dressed";
import { Feel } from "@/components/feel";
import { Figure } from "@/components/figure";
import { Cutouts } from "@/components/cutouts";
import { Look } from "@/components/look";
import { Working } from "@/components/working";
import { Hue } from "@/components/hue";
import { Mascot } from "@/components/mascot";
import { ShareOutfit } from "@/components/share";
import { Spin } from "@/components/spin";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { requireUser } from "@/lib/auth";
import type { Garment } from "@/lib/db/schema";
import { getGarments, getProfile, getVerdicts, getWears, uncut } from "@/lib/data";
import { addDays, daysBetween, format, today } from "@/lib/dates";
import { canUseAi, googleConfigured, picturesOn } from "@/lib/env";
import { lookKey, lookUrl, readyLooks } from "@/lib/look";
import { eventsOn, googleConnected, GoogleAccessError } from "@/lib/google";
import { explain, GOOD_ENOUGH, suggest, surprises, type DayContext } from "@/lib/stylist/engine";
import { RUNS_SHIFT } from "@/lib/person";
import { headline, planOf, skyOf, tipFor } from "@/lib/stylist/brief";
import { choose, type Chosen } from "@/lib/stylist/choose";
import { learn } from "@/lib/stylist/learn";
import { inSentence, lesson, oneOf, payoff } from "@/lib/stylist/payoff";
import { occasionFor, type CalendarEvent } from "@/lib/stylist/occasion";
import { getForecast } from "@/lib/stylist/weather";
import { getToKnow } from "@/lib/profile-guess";
import { extrasFor } from "@/lib/stylist/gaps";
import { turnOf } from "@/lib/turn";
import { OneWaiting, Products } from "@/components/products";
import { Turn } from "@/components/turn";
import { matchShades } from "@/lib/shade";
import { understand } from "@/lib/understand";
import { aboutClothes, rotate } from "@/lib/stylist/remarks";
import { COLORS, slotOf } from "@/lib/wardrobe";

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

export default async function Today() {
  const user = await requireUser();
  const profile = await getProfile(user.id);
  const day = today(profile.timezone);
  const garments = await getGarments(user.id);
  const owned = garments.filter((g) => g.status === "owned");
  // Someone new builds their wardrobe first, then sees it, then gets dressed.
  if (!owned.length) redirect(garments.length ? "/wardrobe/review" : "/wardrobe/add");

  const [diary, verdicts, forecast, { events, note }] = await Promise.all([
    getWears(user.id, "2000-01-01"),
    getVerdicts(user.id, addDays(day, -120)),
    profile.latitude != null && profile.longitude != null ? getForecast(profile.latitude, profile.longitude, profile.timezone) : null,
    calendar(day, profile.timezone),
  ]);
  const wears = diary.filter((w) => w.day >= addDays(day, -90));
  const example = owned.every((g) => g.source === "sample");
  const waiting = garments.length - owned.length;
  const weather = forecast?.get(day);
  const occasion = occasionFor(day, events, profile.workFormality);
  const byId = new Map(owned.map((g) => [g.id, g]));
  const learned = learn(verdicts, day, occasion.key, (id) => byId.get(id)?.kind, wears.filter((w) => w.day < day).sort((a, b) => (a.day < b.day ? -1 : 1)));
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
  const history = wears.map((w) => ({ daysAgo: daysBetween(w.day, day), garmentIds: w.garmentIds }));
  const chosen = (wears.find((w) => w.day === day)?.garmentIds ?? []).flatMap((id) => byId.get(id) ?? []);
  const past = diary.filter((w) => w.day < day).sort((a, b) => (a.day < b.day ? 1 : -1)).slice(0, 12)
    .map((w) => ({ day: w.day, felt: w.felt, pieces: w.garmentIds.flatMap((id) => byId.get(id) ?? []) })).filter((w) => w.pieces.length);
  const reward = chosen.length > 0 && payoff(chosen, owned, diary, day);
  // Asked while it is still fresh. After a few days nobody remembers.
  const last = past[0] && daysBetween(past[0].day, day) <= 4 ? past[0] : null;
  const [turned] = verdicts.filter((v) => v.day === day).sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  const tip = tipFor(weather, occasion, chosen);

  const long = profile.shopFor === "women";
  const turn = await turnOf("today");
  // Nothing to buy is better than something for the wrong department.
  const extras = chosen.length && (profile.told.includes("shopFor") || profile.guessed.shopFor) ? extrasFor(chosen, owned, ctx, profile) : [];
  const extra = extras.length ? extras[turn % extras.length] : null;
  // Hue matches the piece that shows most.
  const worth = (["dress", "outer", "layer", "top"] as const).flatMap((s) => chosen.find((g) => slotOf(g) === s) ?? [])[0];
  const instead = extra?.replaces ? byId.get(extra.replaces) : null;
  const ai = canUseAi(user) && !example;
  after(() => matchShades(user.id, owned));
  // Ready before anyone opens You or Shop.
  after(() => getToKnow(user, profile, owned));
  /** The realistic picture of each outfit, if it has been made before. */
  const pictures = async (outfits: Garment[][]) => {
    if (!ai || !picturesOn()) return outfits.map(() => undefined);
    const keys = outfits.map((o) => lookKey(o, profile.shopFor));
    const ready = await readyLooks(user.id, keys);
    return keys.map((key) => ({ ready: ready.has(key) ? lookUrl(key) : undefined }));
  };
  const [worn] = chosen.length ? await pictures([chosen]) : [];

  async function Options() {
    const wardrobe = ai ? await understand(user.id, owned) : owned;
    const known = new Map(wardrobe.map((g) => [g.id, g]));
    const options: Chosen[] = ai
      ? await choose(user.id, wardrobe, ctx, history, { day, plan: planOf(occasion), verdicts: verdicts.length })
      : suggest(wardrobe, ctx, history);
    if (!options.length) {
      return (
        <div className="empty">
          <h2>Not enough clothes for an outfit yet</h2>
          <p>DressUp needs at least one top and one bottom, or a dress.</p>
          <div className="row"><Link className="button" href="/wardrobe/add">Add clothes</Link></div>
        </div>
      );
    }
    const outfits = options.map((o) => o.pieces.map((p) => known.get(p.id)!));
    const real = await pictures(outfits);
    const pairs = wardrobe.filter((g) => g.everyday && slotOf(g) === "shoes");
    const barefoot = !options.some((o) => o.pieces.some((p) => slotOf(p) === "shoes"));
    const surprise = surprises(wardrobe, ctx, history, options).map((o) => o.pieces.map((p) => p.id));
    const closet = wardrobe.filter((g) => g.everyday && !["accessory", "special"].includes(slotOf(g)))
      .map(({ id, name, kind, color, hex, accent, pattern, warmth, formality, waterproof }) => ({ id, name, kind, color, hex, accent, pattern, warmth, formality, waterproof }));
    return (
      <>
        {barefoot && <p className="note">{pairs.length ? "Your only shoes here are sandals, and it is no day for them." : "You have no everyday shoes saved, so these outfits have none."} <Link href="/wardrobe/basics">Tick a pair you own</Link></p>}
        <div className="looks">
          {options.map((o, i) => (
            <Look key={o.pieces.map((p) => p.id).join()} title={i ? "Or something different" : "Best for today"} garments={outfits[i]} long={long} real={real[i]} actions={
              <>
                <WearButton day={day} ids={o.pieces.map((p) => p.id)} />
                <NotForMe pieces={o.pieces.map(({ id, name }) => ({ id, name }))} action={turnDown.bind(null, day, occasion.key, o.pieces.map((p) => p.id))} />
              </>
            }>
              <ul className="reasons">
                {o.score < GOOD_ENOUGH && <li>A compromise: your wardrobe has no strong match for today. <Link href="/shop">See what would help</Link></li>}
                {[...(o.why ? [o.why] : []), ...explain(o, ctx, history, Boolean(weather))].slice(0, 2).map((r) => <li key={r}>{r}</li>)}
              </ul>
            </Look>
          ))}
        </div>
        {surprise.length > 1 && <div className="chance"><p>Neither? Let your wardrobe decide. It only lands on what suits today.</p><Spin outfits={surprise} closet={closet} day={day} long={long} /></div>}
      </>
    );
  }

  return (
    <div className={`day sky-${skyOf(weather)}`}>
      <Turn page="today" turn={turn} />
      <Cutouts items={uncut(garments)} quiet />
      {profile.timezone === "UTC" && <TimezoneSync />}
      <div className="wide">
        {example && <p className="example">This is an example wardrobe. <Link href="/wardrobe/add">Build your own</Link></p>}
        <section className="brief">
          <p>{format(day, { weekday: "long", day: "numeric", month: "long" })}</p>
          <h1>{headline(weather, occasion)}</h1>
          {weather
            ? <p>Feels like {degrees(weather.lowC)} to {degrees(weather.highC)} in {profile.city!.split(",")[0]}, {weather.rainChance}% chance of {weather.snow ? "snow" : "rain"}.</p>
            : profile.city
              ? <p>The forecast is unavailable, so these assume a dry, mild day ({degrees(18)}).</p>
              : <CityForm />}
          {note && <p className="error">{note}</p>}
          {waiting > 0 && <p><Link href="/wardrobe/review">{waiting} new {waiting === 1 ? "piece is" : "pieces are"} waiting</Link> for you to look over.</p>}
          <Hue lines={[
            tip ? { says: tip.text, sky: skyOf(weather), wears: tip.wears }
              : profile.city ? { says: "I can't see the weather today, so take a look outside for me.", sky: "mild" }
              : { says: "I'm Hue. Tell me your city and I'll watch the weather for you.", sky: "mild" },
            ...rotate(aboutClothes(owned, diary, day, turn), turn),
            { says: "Tell me what you wear and what you don't. That's how I learn your taste.", sky: "warm" },
          ]} />
        </section>

        {last && (
          <Feel key={last.day} day={last.day} felt={last.felt} when={daysBetween(last.day, day) === 1 ? "yesterday's" : `${format(last.day, { weekday: "long" })}'s`}>
            <Figure pieces={last.pieces} long={long} />
          </Feel>
        )}
        {reward ? (
          <Dressed>
            <Swatches pieces={chosen} />
            <div className="reward">
              <h2>{reward.fact}</h2>
              <div className="perch"><Mascot sky="mild" tint={worth ? worth.hex ?? COLORS[worth.color].hex : undefined} /><Progress {...reward} /></div>
              <ShareOutfit><Mascot sky={skyOf(weather)} wears={tip?.wears} /></ShareOutfit>
            </div>
            <Look title="You're wearing" garments={chosen} long={long} real={worn} actions={<ActionButton className="button quiet" action={clearOutfit.bind(null, day)}>Choose something else</ActionButton>}>
            </Look>
            {extra && (
              <section className="extra" aria-labelledby="extra">
                <h2 id="extra">{instead ? "Or try it with" : "Finish it with"} {oneOf(extra.name)}</h2>
                <p className="soft">{instead ? `In place of your ${inSentence(instead.name)}.` : "The one thing this outfit is missing."} <Link href="/shop">More ideas</Link></p>
                <Suspense fallback={<OneWaiting />}>
                  <Products gap={extra} profile={profile} checker={ai ? user.id : null} limit={1} round={Math.floor(turn / extras.length)} />
                </Suspense>
              </section>
            )}
            <Diary today={chosen} days={past} long={long} />
          </Dressed>
        ) : (
          <>
            {turned && <p className="note" role="status">{lesson(turned.reason, byId.get(turned.garmentId ?? "")?.name)}</p>}
            <Suspense fallback={<div className="looks choosing" role="status"><Working job="outfits" seed={Math.random()} /><p>Choosing from your {owned.length} pieces</p><div /><div /></div>}>
              <Options />
            </Suspense>
            <Diary days={past} long={long} />
          </>
        )}
      </div>
    </div>
  );
}
