import "server-only";
import { and, eq, isNull } from "drizzle-orm";
import sharp from "sharp";
import { getDb, schema } from "./db";
import type { Garment } from "./db/schema";
import { fetchPicture } from "./fetch-picture";
import { COLORS, slotOf, type Pattern, type Slot } from "./wardrobe";

const { garment } = schema;
type Lab = [l: number, a: number, b: number];

function toLab(rgb: ArrayLike<number>, at = 0): Lab {
  const [r, g, b] = [0, 1, 2].map((i) => { const v = rgb[at + i] / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const [x, y, z] = [f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047), f(0.2126 * r + 0.7152 * g + 0.0722 * b), f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883)];
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}
const apart = (a: Lab, b: Lab) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const hexOf = (rgb: number[]) => `#${rgb.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`;
const labOf = (hex: string) => toLab([1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)));

/** Where in a shop's picture the garment is, when a model is wearing it. */
const WINDOW: Partial<Record<Slot, [left: number, top: number, right: number, bottom: number]>> = { bottom: [0.3, 0.55, 0.7, 0.92], shoes: [0.05, 0.05, 0.95, 0.95] };

/**
 * The colours of a garment in its shop's picture, or null when the picture shows something else.
 * `guess` is what its name suggests, which is what tells it from the background and from other clothes.
 */
export async function shadeOf(picture: Uint8Array, slot: Slot, pattern: Pattern, guess: string): Promise<{ hex: string; accent: string } | null> {
  const { data, info } = await sharp(picture).resize(110, 110, { fit: "inside" }).removeAlpha().toColourspace("srgb").raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h, channels } = info;
  const pixel = (x: number, y: number) => { const at = (y * w + x) * channels; return { rgb: [data[at], data[at + 1], data[at + 2]], lab: toLab(data, at) }; };
  const corners = [pixel(1, 1), pixel(w - 2, 1)].map((p) => p.lab);
  const [x1, y1, x2, y2] = WINDOW[slot] ?? [0.32, 0.32, 0.68, 0.7];
  const all: ReturnType<typeof pixel>[] = [];
  for (let y = Math.floor(y1 * h); y < y2 * h; y++) for (let x = Math.floor(x1 * w); x < x2 * w; x++) all.push(pixel(x, y));
  const cloth = all.filter((p) => corners.every((c) => apart(p.lab, c) > 7));
  // A pale garment on a pale wall is mostly lost that way, so then everything counts.
  const seen = cloth.length > all.length * 0.2 ? cloth : all;

  // Groups of like pixels, starting from the three that are furthest apart.
  let centres: Lab[] = [seen[seen.length >> 1].lab];
  while (centres.length < 4) centres.push(seen.reduce((far, p) => (Math.min(...centres.map((c) => apart(p.lab, c))) > Math.min(...centres.map((c) => apart(far.lab, c))) ? p : far)).lab);
  let groups: (typeof seen)[] = [];
  for (let round = 0; round < 8; round++) {
    groups = centres.map(() => []);
    for (const p of seen) groups[centres.reduce((best, c, i) => (apart(p.lab, c) < apart(p.lab, centres[best]) ? i : best), 0)].push(p);
    centres = centres.map((c, i) => (groups[i].length ? ([0, 1, 2].map((k) => groups[i].reduce((sum, p) => sum + p.lab[k], 0) / groups[i].length) as Lab) : c));
  }
  const expected = labOf(guess);
  const found = groups.flatMap((g, i) => (g.length < seen.length * 0.08 ? [] : [{
    // Shadows in the folds are not the colour of the cloth, so the lighter part of each group stands for it.
    hex: hexOf([0, 1, 2].map((k) => g.map((p) => p.rgb[k]).sort((a, b) => a - b)[Math.floor(g.length * 0.62)])),
    lab: centres[i], share: g.length / seen.length, off: apart(centres[i], expected),
  }]));
  if (!found.length) return null;
  if (pattern === "plain") {
    const best = found.reduce((a, b) => (b.share - b.off / 45 > a.share - a.off / 45 ? b : a));
    // Names are loose about how light or dark a colour is, so one that fills the picture gets more room.
    return best.off <= (best.share > 0.55 ? 40 : 28) ? { hex: best.hex, accent: "" } : null;
  }
  // A name gives one colour of a print, and not always the main one.
  if (Math.min(...found.map((f) => f.off)) > 28) return null;
  const base = found.reduce((a, b) => (b.share > a.share ? b : a));
  const second = found.filter((f) => f !== base).sort((a, b) => apart(b.lab, base.lab) - apart(a.lab, base.lab))[0];
  return { hex: base.hex, accent: second && apart(second.lab, base.lab) > 12 ? second.hex : "" };
}

/** Takes each garment's colours from its shop's picture. Each is compared once, and `accent` is empty from then on if there is no second colour. */
export async function matchShades(userId: string, garments: Garment[]): Promise<void> {
  const todo = garments.filter((g) => g.accent === null && g.hex && g.imageUrl?.startsWith("https:")).slice(0, 80);
  const lane = async () => {
    for (let g = todo.pop(); g; g = todo.pop()) {
      try {
        const picture = await fetchPicture(g.imageUrl!);
        const shade = picture && (await shadeOf(picture, slotOf(g), g.pattern, g.hex ?? COLORS[g.color].hex));
        // Someone may have corrected the colour meanwhile, and theirs stands.
        await (await getDb()).update(garment).set(shade || { accent: "" }).where(and(eq(garment.id, g.id), eq(garment.userId, userId), eq(garment.color, g.color), isNull(garment.accent)));
      } catch (error) {
        console.error("Shade not matched", error instanceof Error ? error.message : error);
      }
    }
  };
  await Promise.all(Array.from({ length: 6 }, lane));
}
