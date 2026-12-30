import { isHighNeck } from "@/lib/stylist/sense";
import { COLORS, KINDS, type Color, type Kind, type Pattern } from "@/lib/wardrobe";
import { Photo } from "./photo";

// Garments lie flat in a 100 by 120 box. A path in `side` is drawn twice, mirrored.
// `line` is where the seams go. scripts/cloth.py reads all four, so run it after changing one.
interface Drawing { side?: string; body: string; line?: string; inside?: string }

const LONG_SLEEVE = "M32 23 C24 25 19 29 17 36 L5.5 86 C5 89 6.5 91 9 91.6 L16 93 C18.5 93.5 20.5 92 21 89.5 L31 54 Z";
const SHORT_SLEEVE = "M33 22 C25 24 19 27 16 32 L6.5 48 C5.5 50 6 52 8 53 L19 58.5 C21 59.5 23 59 24 57 L32 44 Z";
const COAT_SLEEVE = "M31 20 C23 22 18 26 16 33 L6 84 C5.5 87 7 89 9.5 89.5 L18 91 C20.5 91.4 22 90 22.5 88 L31 52 Z";

const DRAWINGS: Record<Kind, Drawing> = {
  tshirt: {
    side: SHORT_SLEEVE,
    body: "M36 20 C41 28 59 28 64 20 L71 22.5 C75 24.5 76.5 29 76 35 L74.5 62 L75.5 101 C75.5 103 74.5 104 72.5 104 L27.5 104 C25.5 104 24.5 103 24.5 101 L25.5 62 L24 35 C23.5 29 25 24.5 29 22.5 Z",
    line: "M34.5 20.8 C40 31.5 60 31.5 65.5 20.8 M25 100 L75 100",
  },
  polo: {
    side: SHORT_SLEEVE,
    body: "M37 20 L50 30 L63 20 L71 22.5 C75 24.5 76.5 29 76 35 L74.5 62 L75.5 101 C75.5 103 74.5 104 72.5 104 L27.5 104 C25.5 104 24.5 103 24.5 101 L25.5 62 L24 35 C23.5 29 25 24.5 29 22.5 Z",
    line: "M37 20 L41 33 L50 28 L59 33 L63 20 M47.5 30 L47.5 49 L52.5 49 L52.5 30 M50 36 L50 36.1 M50 42 L50 42.1",
    inside: "M37 20 C41 16.5 59 16.5 63 20 L50 31 Z",
  },
  shirt: {
    side: LONG_SLEEVE,
    body: "M37 19 L50 29 L63 19 L71 22 C75 24 76.5 29 76 35 L74 62 L75 100 C75 104 71 106 66 106 C60 106 58 103 50 103 C42 103 40 106 34 106 C29 106 25 104 25 100 L26 62 L24 35 C23.5 29 25 24 29 22 Z",
    line: "M37 19 L40.5 33.5 L50 28 L59.5 33.5 L63 19 M50 29 L50 103 M50 38 L50 38.1 M50 51 L50 51.1 M50 64 L50 64.1 M50 77 L50 77.1 M50 90 L50 90.1 M58 45 L68 45 L68 54 L63 57 L58 54 Z",
    inside: "M37 19 C41 15.5 59 15.5 63 19 L50 30 Z",
  },
  blouse: {
    side: "M33 22 C24 25 19 30 17 37 L4.5 80 C3.5 86 9 92 15 92 C19 92 21 90 21.5 87 L31 54 Z",
    body: "M36 20 L50 44 L64 20 L71 22.5 C75 24.5 76 29 75.5 35 L72 62 L77 101 C77 104 74 105 50 105 C26 105 23 104 23 101 L28 62 L24.5 35 C24 29 25 24.5 29 22.5 Z",
    line: "M50 44 L50 104 M34 23 C36 34 43 42 50 46 M66 23 C64 34 57 42 50 46 M33 62 C35 78 34 90 32 104 M67 62 C65 78 66 90 68 104",
    inside: "M36 20 C41 17 59 17 64 20 L50 43 Z",
  },
  sweater: {
    side: LONG_SLEEVE,
    body: "M36 20 C41 27 59 27 64 20 L71 22.5 C75.5 24.5 77 29 76.5 35 L75 62 L76 98 C76 102 74 104 71 104 L29 104 C26 104 24 102 24 98 L25 62 L23.5 35 C23 29 24.5 24.5 29 22.5 Z",
    line: "M33.5 21 C39.5 32.5 60.5 32.5 66.5 21 M24.5 96.5 L75.5 96.5 M31 97 L31 104 M37 97 L37 104 M43 97 L43 104 M50 97 L50 104 M57 97 L57 104 M63 97 L63 104 M69 97 L69 104",
    inside: "M36 20 C41 16.5 59 16.5 64 20 C59 26.5 41 26.5 36 20 Z",
  },
  cardigan: {
    side: LONG_SLEEVE,
    body: "M36 20 L50 58 L64 20 L71 22.5 C75.5 24.5 77 29 76.5 35 L75 62 L76 100 C76 103 74 105 71 105 L29 105 C26 105 24 103 24 100 L25 62 L23.5 35 C23 29 24.5 24.5 29 22.5 Z",
    line: "M32.5 21 L48 62 L48 105 M67.5 21 L52 62 L52 105 M50 68 L50 68.1 M50 80 L50 80.1 M50 92 L50 92.1 M24.5 98 L48 98 M52 98 L75.5 98 M31 80 L43 80 M57 80 L69 80",
    inside: "M36 20 C41 16.5 59 16.5 64 20 L50 57 Z",
  },
  hoodie: {
    side: LONG_SLEEVE,
    body: "M31 24 C30 12 40 8 50 8 C60 8 70 12 69 24 L72 25 C76 27 77 31 76.5 36 L75 62 L76 99 C76 102 74 104 71 104 L29 104 C26 104 24 102 24 99 L25 62 L23.5 36 C23 31 24 27 28 25 Z",
    line: "M31 24 C36 34 45 36 50 38 C55 36 64 34 69 24 M45.5 36.5 L45 52 M54.5 36.5 L55 52 M34 90 L39 72 L61 72 L66 90 Z M24.5 97 L75.5 97",
    inside: "M36 24 C35 15 42 12.5 50 12.5 C58 12.5 65 15 64 24 C61 31 55 33 50 35 C45 33 39 31 36 24 Z",
  },
  blazer: {
    side: COAT_SLEEVE,
    body: "M37 18 L50 62 L63 18 L71 21 C75.5 23 77 28 76.5 34 L74 60 L77 102 C77 105 75 106.5 72 106.5 C62 106.5 55 104 50 96 C45 104 38 106.5 28 106.5 C25 106.5 23 105 23 102 L26 60 L23.5 34 C23 28 24.5 23 29 21 Z",
    line: "M37 18 L29.5 37 L37 41 L33.5 45 L50 66 L66.5 45 L63 41 L70.5 37 L63 18 M50 66 L50 97 M50 74 L50 74.1 M50 84 L50 84.1 M30 82 L43 82 M57 82 L70 82 M59.5 52 L67 50.5",
    inside: "M37 18 C41 14.5 59 14.5 63 18 L50 61 Z",
  },
  jacket: {
    side: COAT_SLEEVE,
    body: "M36 19 L50 25 L64 19 L72 22 C76 24 77.5 29 77 35 L75.5 60 L76 93 C76 95.5 74.5 97 72 97 L28 97 C25.5 97 24 95.5 24 93 L24.5 60 L23 35 C22.5 29 24 24 28 22 Z",
    line: "M36 19 L38 33 L50 26 L62 33 L64 19 M50 26 L50 97 M24.5 89 L75.5 89 M30 46 L43 46 L43 58 L36.5 61 L30 58 Z M57 46 L70 46 L70 58 L63.5 61 L57 58 Z M53.5 50 L53.5 50.1 M53.5 66 L53.5 66.1 M53.5 80 L53.5 80.1",
    inside: "M36 19 C41 15 59 15 64 19 L50 25 Z",
  },
  coat: {
    side: COAT_SLEEVE,
    body: "M36 16 L50 52 L64 16 L72 19.5 C76 21.5 77.5 26 77 32 L74.5 58 L79.5 113 C79.5 116 78 117 75 117 L25 117 C22 117 20.5 116 20.5 113 L25.5 58 L23 32 C22.5 26 24 21.5 28 19.5 Z",
    line: "M36 16 L27 38 L35.5 43 L32 47 L50 60 L68 47 L64.5 43 L73 38 L64 16 M55 58 L55.5 117 M44 70 L44 70.1 M51 70 L51 70.1 M44 84 L44 84.1 M51 84 L51 84.1 M27 84 L38 82 M73 84 L62 82",
    inside: "M36 16 C41 12.5 59 12.5 64 16 L50 51 Z",
  },
  raincoat: {
    side: COAT_SLEEVE,
    body: "M32 21 C31 10 41 6.5 50 6.5 C59 6.5 69 10 68 21 L72 22.5 C76 24.5 77.5 28 77 33 L75 58 L78 108 C78 111 76.5 112 74 112 L26 112 C23.5 112 22 111 22 108 L25 58 L23 33 C22.5 28 24 24.5 28 22.5 Z",
    line: "M32 21 C36 32 45 33 50 35 C55 33 64 32 68 21 M50 35 L50 112 M53.5 44 L53.5 44.1 M53.5 60 L53.5 60.1 M53.5 76 L53.5 76.1 M53.5 92 L53.5 92.1 M29 78 L42 82 L42 86 L29 82 Z M71 78 L58 82 L58 86 L71 82 Z",
    inside: "M37 21 C36 13 43 11 50 11 C57 11 64 13 63 21 C60 28 55 30 50 32 C45 30 40 28 37 21 Z",
  },
  jeans: {
    body: "M29 8 L71 8 C72 8 73 9 73 10 L78 113 C78 115 77 116 75 116 L59 116 C57 116 56 115 56 113 L50.5 44 L44 113 C44 115 43 116 41 116 L25 116 C23 116 22 115 22 113 L27 10 C27 9 28 8 29 8 Z",
    line: "M27 16 L73 16 M50 16 L50.5 44 M56 17 C56.5 30 54 36 50.5 38 M30 16 C31 25 36 28 42 28 L43 16 M70 16 C69 25 64 28 59 28 L58 16 M50 12 L50 12.1 M22.5 111 L44 111 M56 111 L77.5 111",
  },
  trousers: {
    body: "M31 8 L69 8 C70 8 71 9 71 10 L75 113 C75 115 74 116 72 116 L59 116 C57 116 56 115 56 113 L50.5 42 L44 113 C44 115 43 116 41 116 L28 116 C26 116 25 115 25 113 L29 10 C29 9 30 8 31 8 Z",
    line: "M29 14 L71 14 M50 14 L50.5 42 M40 16 L35.5 115 M60 16 L64.5 115 M33 15 L30.5 31 M67 15 L69.5 31",
  },
  shorts: {
    body: "M28 20 L72 20 C73 20 74 21 74 22 L81 76 C81 78 80 79 78 79.5 L57 81 C55 81 54 80 53.5 78 L50 52 L46.5 78 C46 80 45 81 43 81 L22 79.5 C20 79 19 78 19 76 L26 22 C26 21 27 20 28 20 Z",
    line: "M26 27 L74 27 M50 27 L50 52 M31 28 L27 44 M69 28 L73 44 M19.5 74 L46.5 76.5 M53.5 76.5 L80.5 74",
  },
  skirt: {
    body: "M34 14 L66 14 C67 14 68 15 68 16 C71 40 78 74 84 100 C84.5 103 83 104 81 104.5 C62 108.5 38 108.5 19 104.5 C17 104 15.5 103 16 100 C22 74 29 40 32 16 C32 15 33 14 34 14 Z",
    line: "M32 21 L68 21 M42 22 C39 52 35 80 32 106 M50 22 L50 107 M58 22 C61 52 65 80 68 106",
  },
  dress: {
    side: "M34 14 C28 16 24 19 22 24 L17 36 C16.5 38 17 39 19 40 L28 43 L34 33 Z",
    body: "M38 11 C42 24 58 24 62 11 L69 14 C72 16 73 20 72 25 L67.5 50 C72 74 79 96 83 111 C83.5 114 82 115 80 115.5 C62 119 38 119 20 115.5 C18 115 16.5 114 17 111 C21 96 28 74 32.5 50 L28 25 C27 20 28 16 31 14 Z",
    line: "M36 12 C41 28 59 28 64 12 M32.5 50 C42 53 58 53 67.5 50 M42 54 C38 76 34 98 31 116 M58 54 C62 76 66 98 69 116",
  },
  sneakers: {
    body: "M10 58 C16 62 26 60 32 50 C34 47 37 47 39 49 L58 66 C66 71 82 71 88 76 C92 79 92 84 92 88 L8 88 C7 78 7 66 10 58 Z",
    line: "M7.5 80 L92 80 M35 52 L28 62 M41 53 L35 62 M47 59 L41 67 M53 64 L47 72 M13 62 C14 68 14 74 13 80 M70 71 C74 74 76 77 76 80",
  },
  shoes: {
    body: "M10 56 C18 62 30 60 36 50 L52 62 C60 70 78 71 87 76 C92 79 92 83 91 86 L38 86 L36 91 L10 91 C8 80 8 66 10 56 Z",
    line: "M9 85 L91 85 M36 50 C34 62 40 70 50 74 L52 62 M42 57 L37 64 M47 61 L42 69 M70 72 C73 76 74 80 74 84",
  },
  boots: {
    body: "M21 38 C30 41 40 41 50 38 C51 38 52 39 52 40 L53 58 C57 70 78 72 87 79 C92 83 92 89 91 93 L44 93 L42 98 L16 98 C14 98 14 96 14 95 L19 40 C19 39 20 38 21 38 Z",
    line: "M14.5 92 L91 92 M29 41 L31 62 C33 67 39 67 41 62 L44 40",
  },
  sandals: {
    body: "M8 80 C26 74 40 80 56 80 C72 80 86 74 92 80 C95 84 92 88 86 88 L14 88 C8 88 5 84 8 80 Z M18 78 C20 60 30 54 38 60 L48 79 L38 79 L32 68 C28 66 26 70 26 78 Z M58 80 C60 64 74 60 82 77 L74 79 C70 70 66 72 66 80 Z",
    line: "M8 84 L92 84",
  },
  accessory: {
    body: "M20 44 L80 44 C81.5 44 82.5 45 82.7 46.5 L88 98 C88 101 86.5 102 84 102 L16 102 C13.5 102 12 101 12 98 L17.3 46.5 C17.5 45 18.5 44 20 44 Z",
    line: "M34 52 L34 34 C34 14 66 14 66 34 L66 52 M17 56 L83 56",
  },
  swimwear: {
    body: "M29 24 L71 24 C72 24 73 25 73 26 L79 68 C79 70 78 71 76 71.5 L57 73 C55 73 54 72 53.5 70 L50 50 L46.5 70 C46 72 45 73 43 73 L24 71.5 C22 71 21 70 21 68 L27 26 C27 25 28 24 29 24 Z",
    line: "M27 31 L73 31 M47 31 L45 44 M53 31 L55 44 M24 54 C29 50 33 50 37 54 C41 58 44 57 48 54 M52 54 C57 50 61 50 65 54 C69 58 73 57 76 54",
  },
  snow: {
    body: "M31 34 L34 8 L41 8 L42 30 L58 30 L59 8 L66 8 L69 34 L78 111 C78 114 77 115 75 115 L58 115 C56 115 55 114 55 112 L50 62 L45 112 C45 114 44 115 42 115 L25 115 C23 115 22 114 22 111 Z",
    line: "M31 42 L69 42 M50 42 L50 62 M34 20 L41 20 M59 20 L66 20 M33 56 L43 58 M67 56 L57 58 M23 104 L45.5 104 M54.5 104 L77.5 104",
  },
  slippers: {
    body: "M8 80 C10 70 22 72 34 62 C48 54 74 62 86 72 C93 78 93 84 92 88 L10 88 C7 88 7 84 8 80 Z",
    line: "M8 82 L92 82 M34 62 C30 70 36 78 46 81",
  },
};

const isDark = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));
  return 0.3 * r + 0.59 * g + 0.11 * b < 118;
};

/** Worn open, so that what is underneath shows. */
const OPEN: Kind[] = ["jacket", "coat", "raincoat"];

/** Shared gradients and prints. Rendered once, in the layout. */
export function GarmentDefs() {
  return (
    <svg width="0" height="0" aria-hidden="true" style={{ position: "absolute" }}>
      <defs>
        {([["light", "rgb(255 255 255 / 0.45)"], ["dark", "rgb(34 30 32 / 0.38)"]] as const).map(([tone, ink]) => (
          <g key={tone}>
            <pattern id={`p-striped-${tone}`} width="10" height="7" patternUnits="userSpaceOnUse"><path d="M0 1.5 H10" stroke={ink} strokeWidth="2.2" /></pattern>
            <pattern id={`p-checked-${tone}`} width="13" height="13" patternUnits="userSpaceOnUse"><path d="M0 3 H13 M3 0 V13" stroke={ink} strokeWidth="4" opacity="0.6" /><path d="M0 9 H13 M9 0 V13" stroke={ink} strokeWidth="0.8" /></pattern>
            <pattern id={`p-floral-${tone}`} width="18" height="18" patternUnits="userSpaceOnUse">
              <g fill={ink}><circle cx="5" cy="3" r="1.7" /><circle cx="7.5" cy="5" r="1.7" /><circle cx="6.5" cy="8" r="1.7" /><circle cx="3.5" cy="8" r="1.7" /><circle cx="2.5" cy="5" r="1.7" /><circle cx="14" cy="12" r="1.3" /><circle cx="16" cy="14" r="1.3" /><circle cx="14" cy="16" r="1.3" /><circle cx="12" cy="14" r="1.3" /></g>
            </pattern>
            <pattern id={`p-graphic-${tone}`} width="100" height="120" patternUnits="userSpaceOnUse"><circle cx="50" cy="54" r="11" fill={ink} /><path d="M36 72 H64" stroke={ink} strokeWidth="3" /></pattern>
          </g>
        ))}
        {(Object.keys(DRAWINGS) as Kind[]).filter((k) => DRAWINGS[k].inside).map((k) => (
          <clipPath key={k} id={`cloth-${k}`}>
            <path d={DRAWINGS[k].body} />
            {DRAWINGS[k].side && <><path d={DRAWINGS[k].side} /><path d={DRAWINGS[k].side} transform="matrix(-1 0 0 1 100 0)" /></>}
          </clipPath>
        ))}
        <clipPath id="worn-open"><path d="M-5 0 H36 C40 30 43 60 40 125 H-5 Z M105 0 H64 C60 30 57 60 60 125 H105 Z" /></clipPath>
        <clipPath id="worn-neck"><path d="M30 0 H70 V60 H30 Z" /></clipPath>
        <clipPath id="worn-under"><path d="M27 0 H73 V97 H28 Z" /></clipPath>
        <clipPath id="worn-below"><path d="M44 0 H86 V95 H140 V240 H-10 V95 H44 Z" /></clipPath>
        <linearGradient id="shoe-light"><stop offset="0" stopColor="#000" stopOpacity="0.3" /><stop offset="0.35" stopColor="#fff" stopOpacity="0.22" /><stop offset="0.6" stopColor="#fff" stopOpacity="0" /><stop offset="1" stopColor="#000" stopOpacity="0.34" /></linearGradient>
        <linearGradient id="skin"><stop offset="0" stopColor="#000" stopOpacity="0.2" /><stop offset="0.32" stopColor="#fff" stopOpacity="0.14" /><stop offset="0.62" stopColor="#000" stopOpacity="0.02" /><stop offset="1" stopColor="#000" stopOpacity="0.26" /></linearGradient>
        <linearGradient id="hair" x2="0.4" y2="1"><stop offset="0" stopColor="#5a4038" /><stop offset="1" stopColor="#2c1d1a" /></linearGradient>
        <radialGradient id="floor"><stop offset="0" stopColor="#1c0d16" stopOpacity="0.4" /><stop offset="1" stopColor="#1c0d16" stopOpacity="0" /></radialGradient>
        <clipPath id="worn-tucked"><path d="M-5 0 H105 V93 H74 V90 H26 V93 H-5 Z" /></clipPath>
      </defs>
    </svg>
  );
}

interface Shown { kind: Kind; color: Color; hex?: string | null; pattern?: Pattern; name?: string }

/** One garment in its 100 by 120 box. `worn` leaves the neck see-through and opens coats, for layering. */
export function Drawing({ kind, color, hex, pattern = "plain", name = "", worn = false }: Shown & { worn?: boolean }) {
  const { side, body, inside } = DRAWINGS[kind];
  const fill = hex ?? COLORS[color].hex;
  const dark = isDark(fill);
  const tone = dark ? "light" : "dark"; // of the print, so it shows up on the cloth
  const edge = { stroke: "#000", strokeOpacity: dark ? 0.3 : 0.14, strokeWidth: 0.4, strokeLinejoin: "round" as const };
  const print = pattern !== "plain" && `url(#p-${pattern}-${tone})`;
  const sleeve = side && <><path d={side} fill={fill} {...edge} />{print && pattern !== "graphic" && <path d={side} fill={print} />}</>;
  const rollNeck = isHighNeck({ kind, name });
  const open = worn && OPEN.includes(kind);
  return (
    <g clipPath={open ? "url(#worn-open)" : undefined}>
      {sleeve}
      {sleeve && <g transform="matrix(-1 0 0 1 100 0)">{sleeve}</g>}
      {inside && !worn && <path d={inside} fill={fill} />}
      <path d={body} fill={fill} {...edge} />
      {print && <path d={body} fill={print} />}
      {kind === "accessory" && <path d="M34 48 V34 C34 14 66 14 66 34 V48" fill="none" stroke={fill} strokeWidth="4" />}
      {kind === "sneakers" && <path d="M7.5 80 L92 80 L92 88 L8 88 Z" fill="#fff" fillOpacity="0.85" />}
      {/* Folds, seams and weave, from scripts/cloth.py. */}
      <image href={`/cloth/${kind}.webp`} width="100" height="120" clipPath={worn && inside ? `url(#cloth-${kind})` : undefined} />
      {rollNeck && (
        <>
          <path d="M36 24 C36.500 17 37.500 12 39 8.500 C45 6 55 6 61 8.500 C62.500 12 63.500 17 64 24 C58 30.500 42 30.500 36 24 Z" fill={fill} {...edge} />
          <path d="M36 24 C42 30.500 58 30.500 64 24 L63.500 20 C57 26 43 26 36.500 20 Z" fill="#000" fillOpacity="0.16" />
          <path d="M39 8.500 C45 11.500 55 11.500 61 8.500 C55 6 45 6 39 8.500 Z" fill="#000" fillOpacity="0.3" />
          <path d="M43 12 V25 M50 12.500 V26.500 M57 12 V25" fill="none" stroke="#000" strokeOpacity="0.1" strokeWidth="0.7" />
        </>
      )}
      {open && <path clipPath={`url(#cloth-${kind})`} d="M36 0 C40 30 43 60 40 125 M64 0 C60 30 57 60 60 125" fill="none" stroke="#000" strokeOpacity="0.3" strokeWidth="1.2" />}
    </g>
  );
}

/** Shoes seen from the front, as they look on someone standing. The ankle is at the origin. */
const FRONTS: Partial<Record<Kind, { upper: string; line: string; sole: string; soleFill?: string }>> = {
  sneakers: {
    upper: "M-5 -5 H5 C5.500 1 7.800 6 7.800 11 C7.800 15 5 17 0 17 C-5 17 -7.800 15 -7.800 11 C-7.800 6 -5.500 1 -5 -5 Z",
    line: "M-5.800 10.500 C-4 7.500 4 7.500 5.800 10.500 M-3 -0.500 H3 M-3.300 2 H3.300 M-3.600 4.500 H3.600",
    sole: "M-7.900 11.500 C-7 15 -4 15.700 0 15.700 C4 15.700 7 15 7.900 11.500 L7.900 14 C7.500 17.500 4 18.600 0 18.600 C-4 18.600 -7.500 17.500 -7.900 14 Z", soleFill: "#f4f4f1",
  },
  shoes: {
    upper: "M-4.500 -5 H4.500 C5 2 6.800 7 6.600 11.500 C6.300 16 3.500 18 0 18 C-3.500 18 -6.300 16 -6.600 11.500 C-6.800 7 -5 2 -4.500 -5 Z",
    line: "M-5.600 8.500 C-3 11 3 11 5.600 8.500 M-2.500 1 H2.500 M-2.800 3.300 H2.800 M-2.800 5.600 H2.800",
    sole: "M-6.700 12 C-6.200 16.300 -3.500 17.600 0 17.600 C3.500 17.600 6.200 16.300 6.700 12 L6.800 13.500 C6.300 17.800 3.500 19.300 0 19.300 C-3.500 19.300 -6.300 17.800 -6.800 13.500 Z",
  },
  boots: {
    upper: "M-6.500 -12 H6.500 C6.500 -2 7.600 6 7.300 11.500 C7 16 4 18 0 18 C-4 18 -7 16 -7.300 11.500 C-7.600 6 -6.500 -2 -6.500 -12 Z",
    line: "M-6.300 3 C-3 6.500 3 6.500 6.300 3 M-5 -12 L-4 1 M5 -12 L4 1",
    sole: "M-7.400 12 C-6.800 16.300 -4 17.600 0 17.600 C4 17.600 6.800 16.300 7.400 12 L7.600 13.800 C7 18.300 4 19.800 0 19.800 C-4 19.800 -7 18.300 -7.600 13.800 Z",
  },
  sandals: {
    upper: "M-6.500 1 C-3 -1.500 3 -1.500 6.500 1 L6.500 4 C3 1.500 -3 1.500 -6.500 4 Z M-7 9 C-3 6 3 6 7 9 L7.200 13 C3 10 -3 10 -7.200 13 Z", line: "",
    sole: "M-6 -2 C-7.500 4 -8 12 -6 16 C-4 19 4 19 6 16 C8 12 7.500 4 6 -2 C3 -4 -3 -4 -6 -2 Z", soleFill: "#c9ad86",
  },
};

export function Front({ kind, color, hex }: Shown) {
  const front = FRONTS[kind];
  if (!front) return null;
  const fill = hex ?? COLORS[color].hex;
  const sole = <path d={front.sole} fill={front.soleFill ?? "#1d1a1c"} stroke="#000" strokeOpacity="0.18" strokeWidth="0.3" />;
  return (
    <>
      {kind === "sandals" && sole}
      <path d={front.upper} fill={fill} stroke="#000" strokeOpacity="0.2" strokeWidth="0.35" />
      <path d={front.upper} fill="url(#shoe-light)" />
      <path d={front.line} fill="none" stroke={isDark(fill) ? "#fff" : "#000"} strokeOpacity="0.3" strokeWidth="0.55" strokeLinecap="round" />
      {kind !== "sandals" && sole}
    </>
  );
}

/** A garment's own picture, or a drawing of it when there is none or it no longer loads. */
/** `decorative` is for pictures with the name written beside them. */
export function GarmentArt({ imageUrl, decorative, name, ...shown }: Shown & { imageUrl?: string | null; decorative?: boolean }) {
  const label = decorative ? "" : name ?? KINDS[shown.kind].label;
  const drawing = (
    <svg className="garment-art" viewBox="0 0 100 120" role="img" aria-label={label}>
      <Drawing {...shown} name={name} />
    </svg>
  );
  return imageUrl ? <Photo src={imageUrl} alt={label}>{drawing}</Photo> : drawing;
}
