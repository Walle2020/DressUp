// What DressUp goes by about a person. Everything is optional. What the clothes show is guessed (`lib/profile-guess.ts`), the rest is asked,
// and nothing is ever read from what someone looks like in a photo.

export const AGE_RANGES = ["18-24", "25-34", "35-44", "45-54", "55-64", "65+"] as const;
export type AgeRange = (typeof AGE_RANGES)[number];
export const isAgeRange = (v: unknown): v is AgeRange => AGE_RANGES.includes(v as AgeRange);

export const STYLES = {
  classic: "Classic and tailored",
  minimal: "Minimal and simple",
  relaxed: "Relaxed and comfortable",
  bold: "Color and pattern",
  sporty: "Sporty",
} as const;
export type StyleKey = keyof typeof STYLES;
export const isStyle = (v: unknown): v is StyleKey => typeof v === "string" && Object.hasOwn(STYLES, v);

export const RUNS = { cold: "I feel the cold", average: "About average", hot: "I run warm" } as const;
/** Shifts the temperature the stylist dresses for, in Celsius. */
export const RUNS_SHIFT = { cold: -4, average: 0, hot: 4 } as const;

export const SPEND = { value: "Good value", mid: "Mid-range", premium: "Premium" } as const;
export type SpendKey = keyof typeof SPEND;
export const isSpend = (v: unknown): v is SpendKey => typeof v === "string" && Object.hasOwn(SPEND, v);
/** Age sets only the starting point for prices. What someone says they spend always wins. */
export const spendOf = (p: { spend: SpendKey | null; ageRange: AgeRange | null }): SpendKey => p.spend ?? (p.ageRange === "18-24" ? "value" : "mid");

/** What someone's clothes can show. Anything else about them has to be asked. */
export const GUESSABLE = ["shopFor", "style", "spend", "workFormality"] as const;
export type Guessable = (typeof GUESSABLE)[number];
export type Answerable = Guessable | "ageRange" | "runs";

/** Merges a form's answers. A guess left as it was stays a guess, so it can still improve. */
export function told<P extends { told: Answerable[]; guessed: Partial<Record<Guessable, string>> }>(current: P, answers: Partial<Pick<P, Answerable & keyof P>>) {
  const said = (Object.keys(answers) as (Answerable & keyof P)[])
    .filter((f) => current.told.includes(f) || !(f in current.guessed) || answers[f] !== current[f]);
  return {
    ...(Object.fromEntries(said.map((f) => [f, answers[f]])) as Partial<P>),
    told: [...new Set([...current.told, ...said])] as Answerable[],
    guessed: Object.fromEntries(Object.entries(current.guessed).filter(([f]) => !said.includes(f as Answerable & keyof P))) as Partial<Record<Guessable, string>>,
  };
}
