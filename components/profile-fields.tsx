import type { ReactNode } from "react";
import type { Profile } from "@/lib/db/schema";
import { AGE_RANGES, RUNS, SPEND, STYLES, type Answerable } from "@/lib/person";
import { FORMALITY_LABELS } from "@/lib/wardrobe";

interface Question { name: Answerable; legend: string; short: string; value: string; options: (readonly [value: string, label: string])[] }

const questions = (p: Profile): Question[] => [
  { name: "shopFor", legend: "Which clothes do you wear?", short: "Clothes", value: p.shopFor, options: [["women", "Women's"], ["men", "Men's"], ["all", "Both"]] },
  { name: "style", legend: "Your style", short: "Style", value: p.style ?? "", options: [...Object.entries(STYLES), ["", "No preference"]] },
  { name: "workFormality", legend: "How you dress for work", short: "For work", value: String(p.workFormality), options: Object.entries(FORMALITY_LABELS) },
  { name: "spend", legend: "What you usually spend on clothes", short: "Usual spend", value: p.spend ?? "", options: Object.entries(SPEND) },
  { name: "ageRange", legend: "Your age", short: "Age", value: p.ageRange ?? "", options: [...AGE_RANGES.map((a) => [a, a] as const), ["", "Rather not say"]] },
  { name: "runs", legend: "Do you feel hot or cold?", short: "Hot or cold", value: p.runs, options: Object.entries(RUNS) },
];

function Choice({ q, answered }: { q: Question; answered: boolean }) {
  return (
    <fieldset className="choice">
      <legend>{q.legend}</legend>
      <div>{q.options.map(([v, label]) => <label key={v}><input type="radio" name={q.name} value={v} defaultChecked={answered && v === q.value} />{label}</label>)}</div>
    </fieldset>
  );
}

function Known({ short, value, note, children }: { short: string; value: string; note?: string; children: ReactNode }) {
  return (
    <details className="known">
      <summary><span>{short}</span><strong>{value}{note && <small>{note}</small>}</strong><em>Change</em></summary>
      {children}
    </details>
  );
}

const City = ({ profile }: { profile: Profile }) => (
  <div className="fields">
    <label className="field">City, for the forecast<input name="city" defaultValue={profile.city ?? ""} autoComplete="address-level2" placeholder="For example, Chicago" /></label>
    <label className="field">Temperature
      <select name="units" defaultValue={profile.units}><option value="F">Fahrenheit</option><option value="C">Celsius</option></select>
    </label>
  </div>
);

/** Asks only what is missing. Everything answered, or worked out from the clothes, is one line that opens to change it. */
export function ProfileFields({ profile }: { profile: Profile }) {
  const why = (name: Answerable) => (profile.guessed as Partial<Record<Answerable, string>>)[name];
  const all = questions(profile);
  const known = all.filter((q) => profile.told.includes(q.name) || why(q.name) !== undefined);
  const open = all.filter((q) => !known.includes(q));
  const guesses = known.some((q) => why(q.name) !== undefined);
  return (
    <>
      {(known.length > 0 || profile.city) && (
        <div>
          {guesses && <p className="soft">DressUp worked some of this out from your clothes. Change anything that is wrong.</p>}
          {known.map((q) => (
            // A new answer closes the row again.
            <Known key={q.name + q.value} short={q.short} value={q.options.find(([v]) => v === q.value)?.[1] ?? "Not set"} note={why(q.name) && `Our guess. ${why(q.name)}`}>
              <Choice q={q} answered />
            </Known>
          ))}
          {profile.city && <Known key={profile.city + profile.units} short="City" value={`${profile.city}, in ${profile.units === "F" ? "Fahrenheit" : "Celsius"}`}><City profile={profile} /></Known>}
        </div>
      )}
      {(open.length > 0 || !profile.city) && (
        <>
          {known.length > 0 && <h2>{guesses ? "What your clothes don't show" : "Still to answer"}</h2>}
          {open.map((q) => <Choice key={q.name} q={q} answered={false} />)}
          {!profile.city && <City profile={profile} />}
        </>
      )}
    </>
  );
}
