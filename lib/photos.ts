// Shared by the browser, which shrinks and crops photos, and the server, which has them read.

/** Photos per request: enough for the reader to spot repeats, small enough for the request limit. */
export const BATCH = 4;
export const MAX_PHOTOS = 60;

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
export type PhotoResult = { error: string } | { found: number; seenAgain: number; groups: number; pictures: Picture[] };
