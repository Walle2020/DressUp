// Shared by the browser, which shrinks and crops photos, and the server, which has them read.
import type { Color, Kind, Pattern } from "./wardrobe";

/** Photos per request: enough for the reader to spot repeats, small enough for the request limit. */
export const BATCH = 4;
/** Read from one choice, newest first. More than this takes a phone too long to hand over. */
export const MAX_PHOTOS = 100;
/** Batches read at the same time. */
export const LANES = 3;

const PATCH = 28;
const MAX_PATCHES = 1568;
const MAX_EDGE = 1568;

/**
 * The largest size the reader accepts without resizing the photo itself.
 * It answers with pixel positions, so they only line up if nothing is resized on the way.
 */
export function readingSize(width: number, height: number): { width: number; height: number } {
  let scale = Math.min(1, MAX_EDGE / Math.max(width, height));
  for (;;) {
    const w = Math.max(1, Math.round(width * scale));
    const h = Math.max(1, Math.round(height * scale));
    if (Math.ceil(w / PATCH) * Math.ceil(h / PATCH) <= MAX_PATCHES) return { width: w, height: h };
    scale *= 0.98;
  }
}

export type Box = [x1: number, y1: number, x2: number, y2: number];

/** Turns a box from the reader into a slightly roomier crop of the original, or null if it makes no sense. */
export function cropArea(box: Box, read: { width: number; height: number }, original: { width: number; height: number }) {
  const [x1, y1, x2, y2] = box;
  if (![x1, y1, x2, y2].every(Number.isFinite) || x2 - x1 < read.width * 0.03 || y2 - y1 < read.height * 0.03) return null;
  const padX = (x2 - x1) * 0.05;
  const padY = (y2 - y1) * 0.05;
  const left = Math.max(0, x1 - padX);
  const top = Math.max(0, y1 - padY);
  const right = Math.min(read.width, x2 + padX);
  const bottom = Math.min(read.height, y2 + padY);
  if (right <= left || bottom <= top) return null;
  const sx = original.width / read.width;
  const sy = original.height / read.height;
  return { x: left * sx, y: top * sy, width: (right - left) * sx, height: (bottom - top) * sy };
}

export interface Picture { id: string; photo: number; box: Box }
/** A photo where several people share the focus, with a box round each. Only the owner can say which is them. */
export interface Group { photo: number; people: Box[] }
export type PhotoResult = { error: string } | { found: number; seenAgain: number; groups: Group[]; pictures: Picture[] };

/** Side of the tiny color copy used to spot repeats. */
export const THUMB = 16;

/**
 * Whether two tiny copies show the same shot. Strict about any one spot changing:
 * mirror photos in the same room differ only in the clothes, and those must both be read.
 */
export function samePicture(a: Uint8ClampedArray, b: Uint8ClampedArray): boolean {
  let total = 0;
  for (let i = 0; i < a.length; i += 4) {
    const spot = Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]);
    if (spot > 110) return false;
    total += spot;
  }
  return total / (a.length / 4) < 18;
}

/** When a photo was taken, from the details a camera writes near the start of a JPEG or HEIC file. Null if there are none. */
export function takenAt(start: Uint8Array): number | null {
  const text = new TextDecoder("latin1").decode(start);
  // The first date can be when it was edited. The original one is never later.
  const dates = [...text.matchAll(/((?:19|20)\d\d):(\d\d):(\d\d) (\d\d):(\d\d):(\d\d)/g)].map(([, y, mo, d, h, mi, s]) => Date.UTC(+y, +mo - 1, +d, +h, +mi, +s));
  return dates.length ? Math.min(...dates) : null;
}

/** The newest `limit` photos. A phone can stamp a copy with the moment it was chosen, so the camera's own date comes first. */
export async function newest<T extends Blob & { lastModified: number }>(files: T[], limit = MAX_PHOTOS): Promise<T[]> {
  if (files.length <= limit) return files;
  const dated: { file: T; at: number }[] = [];
  for (const file of files) {
    const start = await file.slice(0, 131_072).arrayBuffer().catch(() => new ArrayBuffer(0));
    dated.push({ file, at: takenAt(new Uint8Array(start)) ?? file.lastModified });
  }
  return dated.sort((a, b) => b.at - a.at).slice(0, limit).map((d) => d.file);
}

interface Seen { id: string; name: string; kind: Kind; color: Color; pattern: Pattern; source: string }

/**
 * Finds the garment a photo item already is. The reader links repeats itself, but only to the list it was given.
 * Batches are read side by side, so anything another batch added meanwhile is compared here instead.
 * Those photos were taken around the same time, so the same type, color and pattern is almost always the same garment.
 */
export function alreadyHave<T extends Seen>(item: Omit<Seen, "id" | "source"> & { sameAs: string | null }, now: T[], listed: Set<string>): T | undefined {
  const alike = (g: T) => g.source === "photo" && g.kind === item.kind && g.color === item.color;
  return now.find((g) => g.id === item.sameAs)
    ?? now.find((g) => alike(g) && g.name.toLowerCase() === item.name.toLowerCase())
    ?? now.find((g) => alike(g) && g.pattern === item.pattern && !listed.has(g.id));
}
