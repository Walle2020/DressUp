// Turns a rough outline of "somebody's clothes" into one garment. Works on plain pixel arrays, so it can be tested without a browser.

const GROUPS = 6;

/** Lightness and two colour axes, spaced the way the eye sees them. */
function toLab(r: number, g: number, b: number): [number, number, number] {
  const f = (v: number) => { const c = v / 255; return c > 0.04045 ? ((c + 0.055) / 1.055) ** 2.4 : c / 12.92; };
  const [R, G, B] = [f(r), f(g), f(b)];
  const h = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const [x, y, z] = [h((0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.9505), h(0.2126 * R + 0.7152 * G + 0.0722 * B), h((0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.089)];
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}

const apart = (a: number[], b: number[]) => Math.hypot((a[0] - b[0]) * 0.6, a[1] - b[1], a[2] - b[2]);

/** The same garment in more or less light. Shadow darkens a colour and greys it, so darker shades get more room. */
function sameCloth(c: number[], main: number[]): boolean {
  const [strength, mainStrength] = [Math.hypot(c[1], c[2]), Math.hypot(main[1], main[2])];
  if (Math.abs(c[0] - main[0]) > 42) return false;
  if (mainStrength < 12) return strength < 16 && Math.abs(c[0] - main[0]) < 32;
  if (strength < mainStrength * 0.28) return false;
  const turn = Math.abs(Math.atan2(c[2], c[1]) - Math.atan2(main[2], main[1]));
  return Math.min(turn, 2 * Math.PI - turn) < 0.45;
}

/** Marks everything reachable from the start, four ways. */
function flood(open: Uint8Array, w: number, h: number, seen: Uint8Array, start: number): number[] {
  const found = [start];
  seen[start] = 1;
  for (let at = 0; at < found.length; at++) {
    const i = found[at];
    const x = i % w;
    for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) {
      if (j < 0 || j >= w * h || seen[j] || !open[j]) continue;
      seen[j] = 1;
      found.push(j);
    }
  }
  return found;
}

/** Averages over a square, which softens an edge or, with a threshold, grows or shrinks a shape. */
function blur(v: Float32Array, w: number, h: number, r: number): Float32Array {
  const pass = (from: Float32Array, step: number, size: number, lines: number, jump: number) => {
    const to = new Float32Array(from.length);
    for (let l = 0; l < lines; l++) {
      let sum = 0;
      const at = (k: number) => from[l * jump + Math.min(size - 1, Math.max(0, k)) * step];
      for (let k = -r; k <= r; k++) sum += at(k);
      for (let k = 0; k < size; k++) { to[l * jump + k * step] = sum / (2 * r + 1); sum += at(k + r + 1) - at(k - r); }
    }
    return to;
  };
  return pass(pass(v, 1, w, h, w), w, h, w, 1);
}

/** Where a hand or another garment is in front of this one, so cloth must carry on behind it. Bare background is never marked: that is where the garment ends. */
function covered(shape: Uint8Array, inFront: Uint8Array, w: number, h: number, worn: Worn): Uint8Array {
  const n = w * h;
  const sides = new Uint8Array(n); // 1 left, 2 right, 4 above, 8 below
  for (let y = 0; y < h; y++) {
    for (let x = 0, met = 0; x < w; x++) { const i = y * w + x; if (shape[i]) met = 1; else sides[i] |= met; }
    for (let x = w - 1, met = 0; x >= 0; x--) { const i = y * w + x; if (shape[i]) met = 2; else sides[i] |= met; }
  }
  for (let x = 0; x < w; x++) {
    for (let y = 0, met = 0; y < h; y++) { const i = y * w + x; if (shape[i]) met = 4; else sides[i] |= met; }
    for (let y = h - 1, met = 0; y >= 0; y--) { const i = y * w + x; if (shape[i]) met = 8; else sides[i] |= met; }
  }
  // A neck has cloth on three sides but none above, and the legs under a pair of shorts have none below. Neither is a gap.
  const must = worn === "bottom" ? 8 : 4;
  const hidden = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const around = (sides[i] & 1) + ((sides[i] >> 1) & 1) + ((sides[i] >> 2) & 1) + (sides[i] >> 3);
    hidden[i] = !shape[i] && inFront[i] && sides[i] & must && around >= 3 ? 1 : 0;
  }
  return hidden;
}

/** Paints cloth over the hidden parts, carrying colour in from the cloth around them, with the same grain. */
function mend(rgba: Uint8ClampedArray, cloth: Uint8Array, hidden: Uint8Array, w: number, h: number, r: number) {
  const n = w * h;
  // The rim of a hand is part hand, so colour is taken from a little further in.
  const near = blur(Float32Array.from(hidden), w, h, r * 2);
  const from = new Float32Array(n);
  for (let i = 0; i < n; i++) from[i] = cloth[i] && near[i] < 0.004 ? 1 : 0;
  const todo: number[] = [];
  for (let i = 0; i < n; i++) if (hidden[i] || (cloth[i] && near[i] >= 0.004)) todo.push(i);
  const left = new Set(todo);
  const paint = new Float32Array(n * 3);
  for (let size = r * 2; left.size && size < Math.max(w, h); size *= 2) {
    const soft = (v: Float32Array) => blur(blur(v, w, h, size), w, h, size);
    const weight = soft(from);
    const channels = [0, 1, 2].map((c) => soft(from.map((v, i) => v * rgba[i * 4 + c])));
    for (const i of left) if (weight[i] > 0.06) { for (let c = 0; c < 3; c++) paint[i * 3 + c] = channels[c][i] / weight[i]; left.delete(i); }
  }
  // Each step above reaches a little further in, which leaves rings. Smooth them together.
  const mine = new Float32Array(n);
  for (const i of todo) mine[i] = left.has(i) ? 0 : 1;
  const share = blur(mine, w, h, r * 2);
  const smooth = [0, 1, 2].map((c) => blur(mine.map((v, i) => v * paint[i * 3 + c]), w, h, r * 2));
  for (const i of todo) {
    if (!mine[i]) continue;
    // Grain borrowed from the cloth at the same height keeps the patch from looking airbrushed.
    const grain = (((i * 7919) % 101) / 101 - 0.5) * 5;
    for (let c = 0; c < 3; c++) rgba[i * 4 + c] = smooth[c][i] / share[i] + grain;
  }
}

/** Whether what is left would pass for the garment laid out on its own: nothing cut off, lopsided, ragged, or joined to the next garment. */
function isWhole(rgba: Uint8ClampedArray, shape: Uint8Array, w: number, h: number, painted: number): boolean {
  let [x1, y1, x2, y2] = [w, h, -1, -1];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (shape[y * w + x]) { x1 = Math.min(x1, x); x2 = Math.max(x2, x); y1 = Math.min(y1, y); y2 = Math.max(y2, y); }
  const [bw, bh] = [x2 - x1 + 1, y2 - y1 + 1];
  const area = shape.reduce((sum, v) => sum + v, 0);

  // Running along the edge of the picture means the rest of it is outside.
  const along = (count: number, at: (k: number) => number) => { let on = 0; for (let k = 0; k < count; k++) on += shape[at(k)]; return on / count; };
  const cropped = Math.max(along(w, (x) => 2 * w + x), along(w, (x) => (h - 3) * w + x), along(h, (y) => y * w + 2), along(h, (y) => y * w + w - 3));

  // The best match with its own mirror image.
  let mirror = 0;
  for (let shift = -0.08; shift <= 0.081; shift += 0.02) {
    const middle = x1 + x2 + Math.round(shift * bw);
    let same = 0;
    for (let y = y1; y <= y2; y++) for (let x = x1; x <= x2; x++) { const o = middle - x; if (shape[y * w + x] && o >= 0 && o < w && shape[y * w + o]) same++; }
    mirror = Math.max(mirror, same / (2 * area - same));
  }

  // Bites and spikes disappear when a shape is averaged over a wide square, so a clean outline barely changes.
  const wide = blur(blur(Float32Array.from(shape), w, h, Math.round(bw * 0.045)), w, h, Math.round(bw * 0.045));
  let changed = 0;
  for (let i = 0; i < shape.length; i++) if (shape[i] !== (wide[i] > 0.5 ? 1 : 0)) changed++;

  // A band near the top or bottom in another colour belongs to the next garment.
  const bands = Array.from({ length: 12 }, () => [0, 0, 0, 0]);
  for (let y = y1; y <= y2; y += 2) for (let x = x1; x <= x2; x += 2) {
    const i = y * w + x;
    if (!shape[i]) continue;
    const [band, c] = [bands[Math.floor(((y - y1) / bh) * 12)], toLab(rgba[i * 4], rgba[i * 4 + 1], rgba[i * 4 + 2])];
    band[0] += c[0]; band[1] += c[1]; band[2] += c[2]; band[3]++;
  }
  const shades = bands.filter((b) => b[3]).map((b) => [b[0] / b[3], b[1] / b[3], b[2] / b[3]]);
  const usual = [0, 1, 2].map((c) => shades.map((b) => b[c]).sort((a, b) => a - b)[shades.length >> 1]);
  const odd = Math.max(...shades.map((b) => apart(b, usual)));
  return painted < 0.08 && cropped < 0.12 && mirror > 0.85 && changed / area < 0.035 && odd < 12;
}

export type Worn = "top" | "bottom";
export interface Cut { alpha: Uint8ClampedArray; box: { x: number; y: number; width: number; height: number } }

/**
 * `clothes` is how sure the model is, from 0 to 1, that each pixel is clothing: anyone's, and any garment.
 * `inFront` is the same for skin, which is where hands hide the cloth. Those parts are painted over in `rgba`.
 * The garment asked for fills the middle of the crop. Null unless the result looks like a whole garment.
 */
export function cutGarment(rgba: Uint8ClampedArray, clothes: Float32Array, skin: Float32Array, w: number, h: number, plain: boolean, worn: Worn): Cut | null {
  const n = w * h;
  const sure = new Uint8Array(n);
  for (let i = 0; i < n; i++) sure[i] = clothes[i] > 0.5 ? 1 : 0;
  const keep = plain ? new Uint8Array(n) : sure.slice();

  if (plain) {
    const lab: number[][] = [];
    const weight: number[] = [];
    const height: number[] = [];
    const step = Math.max(1, Math.round(Math.sqrt(n / 12_000)));
    for (let y = 0; y < h; y += step) for (let x = 0; x < w; x += step) {
      const i = y * w + x;
      if (!sure[i]) continue;
      lab.push(toLab(rgba[i * 4], rgba[i * 4 + 1], rgba[i * 4 + 2]));
      height.push(y / h);
      weight.push(Math.exp(-(((x / w - 0.5) / 0.28) ** 2) - ((y / h - 0.5) / 0.32) ** 2));
    }
    if (lab.length < 80) return null;
    // Groups of similar colour, started as far from each other as possible so the answer is always the same.
    const centers = [lab[weight.indexOf(Math.max(...weight))]];
    while (centers.length < GROUPS) centers.push(lab.reduce((far, c) => { const d = Math.min(...centers.map((m) => apart(c, m))); return d > far.d ? { c, d } : far; }, { c: lab[0], d: -1 }).c);
    const nearest = (c: number[]) => centers.reduce((best, m, k) => (apart(c, m) < apart(c, centers[best]) ? k : best), 0);
    let mass: number[] = [];
    let level: number[] = [];
    for (let round = 0; round < 8; round++) {
      const sums = centers.map(() => [0, 0, 0, 0, 0, 0]);
      lab.forEach((c, k) => { const s = sums[nearest(c)]; s[0] += c[0]; s[1] += c[1]; s[2] += c[2]; s[3]++; s[4] += weight[k]; s[5] += height[k]; });
      sums.forEach((s, k) => { if (s[3]) centers[k] = [s[0] / s[3], s[1] / s[3], s[2] / s[3]]; });
      mass = sums.map((s) => s[4]);
      level = sums.map((s) => s[5] / s[3]);
    }
    const main = centers[mass.indexOf(Math.max(...mass))];
    // Something found only along the bottom or top edge is the next garment: jeans under a jacket, or a shirt over trousers.
    const fits = centers.map((c, k) => c === main || (sameCloth(c, main) && level[k] < 0.86 && level[k] > 0.08));
    for (let i = 0; i < n; i++) if (sure[i]) keep[i] = fits[nearest(toLab(rgba[i * 4], rgba[i * 4 + 1], rgba[i * 4 + 2]))] ? 1 : 0;
  }

  // Close small gaps such as seams, then drop thin threads.
  const r = Math.max(1, Math.round(Math.min(w, h) / 110));
  const solid = blur(Float32Array.from(keep), w, h, r);
  const open = new Uint8Array(n);
  for (let i = 0; i < n; i++) open[i] = sure[i] && solid[i] > 0.42 ? 1 : 0;

  // The largest piece is the garment, with any other large one: a zip in another colour can split it down the middle.
  const seen = new Uint8Array(n);
  const pieces: number[][] = [];
  for (let i = 0; i < n; i++) if (open[i] && !seen[i]) pieces.push(flood(open, w, h, seen, i));
  const most = Math.max(0, ...pieces.map((p) => p.length));
  if (most < n * 0.14) return null;
  const whole = new Float32Array(n);
  for (const piece of pieces) if (piece.length > most * 0.12) for (const i of piece) whole[i] = 1;
  // Bridge narrow gaps between and inside them: grow, then shrink back.
  const reach = r * 3;
  const grown = blur(whole, w, h, reach).map((v) => (v > 0.02 ? 1 : 0));
  const back = blur(Float32Array.from(grown), w, h, reach);
  const shape = new Uint8Array(n);
  for (let i = 0; i < n; i++) shape[i] = sure[i] && (whole[i] || back[i] > 0.98) ? 1 : 0;

  // Trim loose threads hanging off it.
  const thick = blur(Float32Array.from(shape), w, h, reach);
  for (let i = 0; i < n; i++) if (thick[i] < 0.36) shape[i] = 0;

  // Pockets, zips and logos are other colours inside it. A gap that is not clothing, such as a face in a hood, stays open.
  const outside = new Uint8Array(n);
  const empty = new Uint8Array(n);
  for (let i = 0; i < n; i++) empty[i] = shape[i] ? 0 : 1;
  for (let i = 0; i < n; i++) if (empty[i] && !outside[i] && (i < w || i >= n - w || i % w === 0 || i % w === w - 1)) flood(empty, w, h, outside, i);
  for (let i = 0; i < n; i++) if (!outside[i] && sure[i]) shape[i] = 1;

  const inFront = new Uint8Array(n);
  for (let i = 0; i < n; i++) inFront[i] = !shape[i] && (skin[i] > 0.4 || sure[i]) ? 1 : 0;
  const hidden = covered(shape, inFront, w, h, worn);
  const visible = shape.reduce((sum, v) => sum + v, 0);
  const gone = hidden.reduce((sum, v) => sum + v, 0);
  // Slivers left between a hand and the cloth go too.
  const joined = blur(Float32Array.from(shape, (v, i) => (v || hidden[i] ? 1 : 0)), w, h, reach).map((v) => (v > 0.02 ? 1 : 0));
  const closed = blur(Float32Array.from(joined), w, h, reach);
  const near = blur(Float32Array.from(hidden), w, h, reach * 2);
  for (let i = 0; i < n; i++) if (!shape[i] && closed[i] > 0.98 && near[i] > 0.02) hidden[i] = 1;
  if (gone) mend(rgba, shape, hidden, w, h, r);
  for (let i = 0; i < n; i++) if (hidden[i]) shape[i] = 1;
  // Points sticking out, such as the tip of a jacket hanging over a waistband.
  const calm = blur(blur(Float32Array.from(shape), w, h, reach * 2), w, h, reach * 2);
  for (let i = 0; i < n; i++) if (calm[i] < 0.36) shape[i] = 0;
  if (!isWhole(rgba, shape, w, h, gone / (visible + gone))) return null;

  const soft = blur(Float32Array.from(shape), w, h, 1);
  const alpha = new Uint8ClampedArray(n);
  let [x1, y1, x2, y2] = [w, h, -1, -1];
  for (let i = 0; i < n; i++) {
    alpha[i] = 255 * Math.min(1, Math.max(0, (soft[i] - 0.4) / 0.5));
    if (alpha[i] < 128) continue;
    const [x, y] = [i % w, Math.floor(i / w)];
    x1 = Math.min(x1, x); x2 = Math.max(x2, x); y1 = Math.min(y1, y); y2 = Math.max(y2, y);
  }
  const box = { x: x1, y: y1, width: x2 - x1 + 1, height: y2 - y1 + 1 };
  // Scraps and slivers look worse than a drawing.
  const filled = shape.reduce((sum, v) => sum + v, 0) / (box.width * box.height);
  if (filled < 0.4 || box.width < w * 0.35 || box.height < h * 0.35) return null;
  return { alpha, box };
}
