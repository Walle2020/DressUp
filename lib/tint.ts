const parts = (hex: string) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));
const mix = (hex: string, into: number, share: number) => `#${parts(hex).map((v) => Math.round(v + (into - v) * share).toString(16).padStart(2, "0")).join("")}`;
const brightness = (hex: string) => { const [r, g, b] = parts(hex); return 0.3 * r + 0.59 * g + 0.11 * b; };

/** Skin, shade and light for a chameleon matching a garment. Black and white are held back, or its features would vanish. */
export function skinFrom(hex: string): [skin: string, shade: string, light: string] {
  const bright = brightness(hex);
  const skin = bright < 75 ? mix(hex, 255, 0.24) : bright > 215 ? mix(hex, 0, 0.12) : mix(hex, 0, 0);
  return [skin, mix(skin, 0, 0.32), mix(skin, 255, 0.5)];
}
