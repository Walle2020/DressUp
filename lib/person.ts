// What people tell DressUp about themselves. Everything here is asked for, optional, and never inferred from photos.

export const AGE_RANGES = ["18-24", "25-34", "35-44", "45-54", "55-64", "65+"] as const;
export type AgeRange = (typeof AGE_RANGES)[number];
export const isAgeRange = (v: unknown): v is AgeRange => AGE_RANGES.includes(v as AgeRange);

export const STYLES = {
  classic: "Classic and tailored",
  minimal: "Minimal and simple",
  relaxed: "Relaxed and comfortable",
  bold: "Colour and pattern",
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
