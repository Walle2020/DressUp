import { slotOf, type Piece } from "@/lib/wardrobe";
import { daysBetween } from "@/lib/dates";
import type { Reason } from "./learn";

export interface Diary { day: string; garmentIds: string[] }
export interface Payoff {
  /** One true thing about today's outfit that was not known before choosing it. */
  fact: string;
  /** Pieces worn so far, today's included, out of all that could be. */
  worn: number;
  total: number;
  /** How many of those were worn for the first time today. */
  fresh: number;
}

export const inSentence = (name: string) => name[0].toLowerCase() + name.slice(1);
/** "a navy blazer", "an olive field jacket", but plain "beige chinos". */
export const oneOf = (name: string) => `${/[^s]s$/.test(name) ? "" : /^[aeiou]/i.test(name) ? "an " : "a "}${inSentence(name)}`;
const list = (names: string[]) => new Intl.ListFormat("en").format(names);
const SHARES = [[1, "all"], [0.75, "three quarters"], [0.5, "half"], [0.25, "a quarter"]] as const;

/** What wearing this adds up to. The diary is all DressUp knows, so nothing here claims more than that. */
export function payoff(chosen: Piece[], wardrobe: (Piece & { everyday?: boolean })[], diary: Diary[], day: string): Payoff {
  const before = diary.filter((d) => d.day < day);
  const last = new Map<string, string>();
  for (const d of before) for (const id of d.garmentIds) if (d.day > (last.get(id) ?? "")) last.set(id, d.day);
  const wearable = wardrobe.filter((p) => p.everyday !== false && slotOf(p) !== "special");
  const total = wearable.length;
  const had = wearable.filter((p) => last.has(p.id)).length;
  const firsts = chosen.filter((p) => !last.has(p.id) && wearable.some((w) => w.id === p.id));
  const worn = had + firsts.length;
  const sum = { worn, total, fresh: firsts.length };

  if (!before.length) return { ...sum, fact: "The first outfit in your diary" };
  const passed = SHARES.find(([share]) => worn >= share * total && had < share * total);
  if (passed && total >= 8) return { ...sum, fact: `You've now worn ${passed[1]} of your wardrobe` };
  const [back] = chosen.flatMap((p) => (last.has(p.id) ? [{ p, days: daysBetween(last.get(p.id)!, day) }] : [])).sort((a, b) => b.days - a.days);
  if (back && back.days >= 21) return { ...sum, fact: `Your ${inSentence(back.p.name)}: back after ${back.days} days` };
  if (firsts.length) return { ...sum, fact: `New to your diary: ${list(firsts.slice(0, 2).map((p) => inSentence(p.name)))}` };
  // The two pieces that make the outfit what it is.
  const pair = (["dress", "layer", "top", "bottom"] as const).flatMap((s) => chosen.find((p) => slotOf(p) === s) ?? []).slice(0, 2);
  const times = before.filter((d) => pair.every((p) => d.garmentIds.includes(p.id))).length;
  if (pair.length === 2 && !times) return { ...sum, fact: `A new pairing: ${list(pair.map((p) => inSentence(p.name)))}` };
  if (times > 1) return { ...sum, fact: `Worn ${times + 1} times now. This one's a favorite` };
  return { ...sum, fact: "Good enough to wear twice" };
}

/** What a rejection changes, in the words of the person who gave it. */
export function lesson(reason: Reason, item?: string): string {
  switch (reason) {
    case "dressy": return "Noted, too dressy. Days like this will lean more casual.";
    case "casual": return "Noted, too casual. Days like this will lean smarter.";
    case "warm": return "Noted, too warm. Your outfits will lean lighter.";
    case "cold": return "Noted, too cold. Your outfits will lean warmer.";
    case "clash": return "Noted. You'll see those pieces together less often.";
    case "item": return item ? `Noted. You'll see your ${inSentence(item)} less often.` : "Noted. You'll see that piece less often.";
  }
}
