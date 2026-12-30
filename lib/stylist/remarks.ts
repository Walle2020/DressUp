import { daysBetween } from "@/lib/dates";
import { COLORS, KINDS, slotOf, type Piece } from "@/lib/wardrobe";
import type { Sky, Wearable } from "./brief";
import type { Gap } from "./gaps";
import { inSentence, oneOf, type Diary } from "./payoff";

/** Something for Hue to say. He takes the colour of what he is talking about, or of a kind of day. */
export interface Remark { says: string; tint?: string; sky?: Sky; wears?: Wearable[] }
type Clothes = Piece & { hex?: string | null; everyday?: boolean };

const tintOf = (p: Clothes) => p.hex ?? COLORS[p.color].hex;
/** Shop names can run to a dozen words, which nobody says out loud. */
export const spoken = (p: Piece) => (p.name.length <= 36 ? inSentence(p.name) : `${p.color === "multicolor" ? "patterned" : p.color} ${KINDS[p.kind].label.toLowerCase()}`);
const isAre = (p: Piece, one: string, many: string) => (/[^s]s$/.test(spoken(p)) ? many : one);
const pick = <T,>(list: T[], turn: number): T | undefined => list[turn % list.length];
const pieces = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const capital = (s: string) => s[0].toUpperCase() + s.slice(1);

/** True things about someone's own clothes. The diary is all DressUp knows of what they wear, so nothing claims more than that. */
export function aboutClothes(owned: Clothes[], diary: Diary[], day: string, turn = 0): Remark[] {
  const wearable = owned.filter((p) => p.everyday !== false && slotOf(p) !== "special" && slotOf(p) !== "accessory");
  const last = new Map<string, string>();
  const times = new Map<string, number>();
  for (const d of diary) for (const id of d.garmentIds) {
    times.set(id, (times.get(id) ?? 0) + 1);
    if (d.day > (last.get(id) ?? "")) last.set(id, d.day);
  }
  const said: Remark[] = [];

  const resting = wearable.flatMap((p) => (last.has(p.id) ? [{ p, days: daysBetween(last.get(p.id)!, day) }] : [])).filter((r) => r.days >= 21).sort((a, b) => b.days - a.days);
  const long = pick(resting.slice(0, 5), turn);
  if (long) said.push({ says: `Your ${spoken(long.p)} ${isAre(long.p, "hasn't", "haven't")} been out in ${long.days} days. Time for a comeback?`, tint: tintOf(long.p) });

  const fresh = diary.length >= 3 ? pick(wearable.filter((p) => !last.has(p.id)), turn) : undefined;
  if (fresh) said.push({ says: `I haven't seen you in your ${spoken(fresh)} yet. Today could be the day.`, tint: tintOf(fresh) });

  const [top] = wearable.filter((p) => (times.get(p.id) ?? 0) >= 3).sort((a, b) => times.get(b.id)! - times.get(a.id)!);
  if (top) said.push({ says: `Your ${spoken(top)} ${isAre(top, "is", "are")} your favorite so far, worn ${times.get(top.id)} times. I can see why.`, tint: tintOf(top) });

  const shades = Map.groupBy(owned.filter((p) => p.color !== "multicolor"), (p) => p.color);
  const [most] = [...shades].sort((a, b) => b[1].length - a[1].length);
  if (most && most[1].length >= 4 && most[1].length / owned.length >= 0.15) said.push({ says: `${most[1].length} of your ${owned.length} pieces are ${most[0]}. I could never commit to one color like that.`, tint: COLORS[most[0]].hex });

  const count = (slot: string) => wearable.filter((p) => slotOf(p) === slot).length;
  const [tops, shoes] = [count("top"), count("shoes")];
  if (tops >= 6 && shoes > 0 && tops >= shoes * 5) said.push({ says: `${tops} tops and ${pieces(shoes, "pair")} of shoes. Your feet would like a word.`, sky: "warm" });
  return said;
}

/** `over` is the coat it needs outdoors, when it is shown without. */
export function aboutOutfit(outfit: Clothes[], over?: Piece): Remark | null {
  const [a, b] = (["dress", "outer", "layer", "top", "bottom"] as const).flatMap((s) => outfit.find((p) => slotOf(p) === s) ?? []);
  return a && b ? { says: `I tried your ${spoken(a)} with your ${spoken(b)}. ${over ? `Outside, your ${spoken(over)} ${isAre(over, "goes", "go")} on top.` : "What do you think?"}`, tint: tintOf(a) } : null;
}

export function aboutGaps(gaps: Gap[]): Remark[] {
  return gaps.map((g) => ({ says: `${capital(oneOf(g.name))} would make at least ${pieces(g.newOutfits, "new outfit")} with what you own.`, tint: COLORS[g.color].hex, wears: ["bag"] }));
}

/** On a piece's own page. */
export function aboutPiece(piece: Clothes, owned: Clothes[], diary: Diary[], day: string): Remark[] {
  const days = diary.filter((d) => d.garmentIds.includes(piece.id));
  const tint = tintOf(piece);
  const said: Remark[] = [];
  const together = owned.filter((p) => p.id !== piece.id && slotOf(p) !== "shoes").map((p) => ({ p, n: days.filter((d) => d.garmentIds.includes(p.id)).length })).sort((a, b) => b.n - a.n)[0];
  if (together?.n >= 2) said.push({ says: `You like it with your ${spoken(together.p)}. That's ${together.n} times now.`, tint: tintOf(together.p) });
  const latest = days.map((d) => d.day).sort().at(-1);
  const ago = latest ? daysBetween(latest, day) : 0;
  if (ago >= 21) said.push({ says: `It's been ${ago} days. I think it misses you.`, tint });
  return [{ says: piece.color === "multicolor" || (piece.pattern && piece.pattern !== "plain") ? "Nice pattern. That one takes me a while." : "Nice color. I can do that one too.", tint }, ...said];
}

/** Starts somewhere else each turn, and never says nothing. */
export const rotate = <T,>(list: T[], turn: number): T[] => list.map((_, i) => list[(i + turn) % list.length]);
