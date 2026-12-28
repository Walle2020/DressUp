import type { Profile } from "@/lib/db/schema";
import { AGE_RANGES, RUNS, SPEND, spendOf, STYLES } from "@/lib/person";
import { FORMALITY_LABELS } from "@/lib/wardrobe";

function Choice({ name, legend, options, value }: { name: string; legend: string; options: readonly (readonly [string, string])[]; value: string }) {
  return (
    <fieldset className="choice">
      <legend>{legend}</legend>
      <div>{options.map(([v, label]) => <label key={v}><input type="radio" name={name} value={v} defaultChecked={v === value} />{label}</label>)}</div>
    </fieldset>
  );
}

export function ProfileFields({ profile }: { profile: Profile }) {
  return (
    <>
      <Choice name="shopFor" legend="Which clothes do you wear?" value={profile.shopFor} options={[["women", "Women's"], ["men", "Men's"], ["all", "Both"]]} />
      <Choice name="ageRange" legend="Your age" value={profile.ageRange ?? ""} options={[...AGE_RANGES.map((a) => [a, a] as const), ["", "Rather not say"]]} />
      <Choice name="style" legend="Your style" value={profile.style ?? ""} options={[...Object.entries(STYLES), ["", "No preference"]]} />
      <Choice name="spend" legend="What you usually spend on clothes" value={spendOf(profile)} options={Object.entries(SPEND)} />
      <Choice name="workFormality" legend="How you dress for work" value={String(profile.workFormality)} options={Object.entries(FORMALITY_LABELS)} />
      <Choice name="runs" legend="Hot or cold?" value={profile.runs} options={Object.entries(RUNS)} />
      <div className="fields">
        <label className="field">City, for the forecast<input name="city" defaultValue={profile.city ?? ""} autoComplete="address-level2" placeholder="For example, Chicago" /></label>
        <label className="field">Temperature
          <select name="units" defaultValue={profile.units}><option value="F">Fahrenheit</option><option value="C">Celsius</option></select>
        </label>
      </div>
    </>
  );
}
