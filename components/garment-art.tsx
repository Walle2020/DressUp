import { COLORS, KINDS, type Color, type Kind } from "@/lib/wardrobe";

// Each drawing hangs from (50, 14) in a 100 by 120 box. Shoes stand on the floor of the box.
const BODY: Record<Kind, string> = {
  tshirt: "M38 22 Q50 31 62 22 L88 34 L80 53 L71 49 L71 100 L29 100 L29 49 L20 53 L12 34 Z",
  polo: "M38 20 L50 27 L62 20 L88 34 L80 53 L71 49 L71 100 L29 100 L29 49 L20 53 L12 34 Z",
  shirt: "M38 20 L50 27 L62 20 L82 29 L93 88 L81 91 L72 54 L72 106 L28 106 L28 54 L19 91 L7 88 L18 29 Z",
  blouse: "M36 21 Q50 42 64 21 L82 30 L95 82 L80 90 L71 56 L75 102 L25 102 L29 56 L20 90 L5 82 L18 30 Z",
  sweater: "M36 21 Q50 30 64 21 L84 31 L95 92 L82 95 L73 58 L73 102 L27 102 L27 58 L18 95 L5 92 L16 31 Z",
  cardigan: "M37 21 L50 56 L63 21 L83 31 L94 92 L82 95 L73 58 L73 104 L27 104 L27 58 L18 95 L6 92 L17 31 Z",
  hoodie: "M33 24 Q34 11 50 11 Q66 11 67 24 L85 33 L95 92 L82 95 L73 58 L73 102 L27 102 L27 58 L18 95 L5 92 L15 33 Z",
  blazer: "M37 20 L50 62 L63 20 L84 29 L94 92 L82 95 L74 58 L76 106 L24 106 L26 58 L18 95 L6 92 L16 29 Z",
  jacket: "M36 20 L50 26 L64 20 L85 30 L95 88 L82 92 L74 56 L74 94 L26 94 L26 56 L18 92 L5 88 L15 30 Z",
  coat: "M36 18 L50 50 L64 18 L84 27 L94 88 L82 91 L74 56 L80 116 L20 116 L26 56 L18 91 L6 88 L16 27 Z",
  raincoat: "M34 22 Q35 10 50 10 Q65 10 66 22 L84 30 L94 88 L82 91 L74 56 L80 112 L20 112 L26 56 L18 91 L6 88 L16 30 Z",
  jeans: "M29 20 L71 20 L76 116 L56 116 L50 50 L44 116 L24 116 Z",
  trousers: "M31 20 L69 20 L73 116 L56 116 L50 48 L44 116 L27 116 Z",
  shorts: "M28 24 L72 24 L80 74 L54 76 L50 52 L46 76 L20 74 Z",
  skirt: "M34 22 L66 22 L84 98 Q50 106 16 98 Z",
  dress: "M38 18 Q50 34 62 18 L70 24 L67 52 L84 112 Q50 119 16 112 L33 52 L30 24 Z",
  sneakers: "M8 82 Q20 84 30 68 L46 76 Q58 90 84 91 Q94 93 93 104 L8 104 Z",
  shoes: "M10 84 Q24 90 36 76 L46 82 Q60 92 82 93 Q94 95 93 103 L36 103 L36 108 L10 108 Z",
  boots: "M24 32 L56 32 L56 78 Q80 82 90 92 Q94 98 93 104 L44 104 L44 109 L20 109 Z",
  sandals: "M8 98 Q50 88 92 98 L92 106 L8 106 Z M24 94 Q34 68 46 92 L40 93 Q34 80 30 94 Z M56 92 Q70 66 82 95 L76 94 Q69 78 62 92 Z",
  accessory: "M22 46 L78 46 L86 104 L14 104 Z M34 46 Q36 22 50 22 Q64 22 66 46 L60 46 Q58 29 50 29 Q42 29 40 46 Z",
  swimwear: "M28 30 L72 30 L79 72 L54 74 L50 56 L46 74 L21 72 Z",
  snow: "M31 38 L34 18 L40 18 L41 38 L59 38 L60 18 L66 18 L69 38 L76 116 L55 116 L50 64 L45 116 L24 116 Z",
  slippers: "M8 92 Q26 90 40 74 Q58 72 78 84 Q93 90 93 104 L8 104 Z",
};

const DETAIL: Partial<Record<Kind, string>> = {
  tshirt: "M36 23 Q50 35 64 23",
  polo: "M50 27 L50 48 M38 20 L43 34 L50 27 L57 34 L62 20",
  shirt: "M50 27 L50 106 M38 20 L42 35 L50 27 L58 35 L62 20",
  sweater: "M34 23 Q50 35 66 23 M27 96 L73 96 M7 86 L19 89 M93 86 L81 89",
  cardigan: "M50 56 L50 104 M27 98 L73 98",
  hoodie: "M37 26 Q50 40 63 26 M45 33 L45 48 M55 33 L55 48 M34 88 L38 74 L62 74 L66 88 Z",
  blazer: "M50 62 L50 106 M37 20 L31 40 L39 44 L50 62 L61 44 L69 40 L63 20 M32 82 L43 82 M57 82 L68 82",
  jacket: "M50 26 L50 94 M36 20 L40 34 L50 26 L60 34 L64 20 M31 52 L44 52 M56 52 L69 52 M26 88 L74 88",
  coat: "M50 50 L50 116 M36 18 L28 40 L38 44 L50 50 L62 44 L72 40 L64 18 M30 84 L42 84 M58 84 L70 84",
  raincoat: "M38 25 Q50 38 62 25 M50 32 L50 112 M30 78 L42 82 M70 78 L58 82",
  jeans: "M28 28 L72 28 M50 28 L50 50 M31 28 Q32 38 42 38 M69 28 Q68 38 58 38",
  trousers: "M30 27 L70 27 M50 27 L50 48 M39 32 L36 116 M61 32 L64 116",
  shorts: "M27 31 L73 31 M50 31 L50 52",
  skirt: "M32 29 L68 29 M44 29 L38 102 M58 29 L64 102",
  dress: "M33 52 L67 52 M42 54 L34 114 M58 54 L66 114",
  sneakers: "M8 97 L93 97 M36 72 L30 80 M43 76 L37 85 M50 81 L45 89",
  shoes: "M10 101 L93 101 M46 82 Q40 90 44 101",
  boots: "M20 103 L93 103 M46 32 L44 60 L56 66",
  swimwear: "M27 37 L73 37 M24 56 Q31 50 37 56 T48 56 M52 56 Q59 50 65 56 T76 56",
  snow: "M31 44 L69 44 M50 44 L50 64 M25 104 L46 104 M54 104 L75 104",
  slippers: "M8 98 L93 98 M40 74 Q36 84 44 92",
};

const STANDS = new Set<Kind>(["sneakers", "shoes", "boots", "sandals", "accessory", "slippers"]);

export function GarmentArt({ kind, color, imageUrl, name }: { kind: Kind; color: Color; imageUrl?: string | null; name?: string }) {
  const label = name ?? KINDS[kind].label;
  if (imageUrl) {
    // Receipt images live on shops' servers, so they bypass next/image and send no referrer.
    // eslint-disable-next-line @next/next/no-img-element
    return <img className="garment-photo" src={imageUrl} alt={label} loading="lazy" referrerPolicy="no-referrer" />;
  }
  const dark = ["black", "navy", "brown", "burgundy"].includes(color);
  return (
    <svg className="garment-art" viewBox="0 0 100 120" role="img" aria-label={label}>
      {!STANDS.has(kind) && (
        <path d="M50 14 L50 8 Q50 3 45 4 M50 14 L30 24 M50 14 L70 24" fill="none" stroke="var(--steel)" strokeWidth="2.2" strokeLinecap="round" />
      )}
      <path d={BODY[kind]} fill={COLORS[color].hex} stroke="var(--ink)" strokeOpacity={dark ? 0.9 : 0.55} strokeWidth="1.4" strokeLinejoin="round" />
      {DETAIL[kind] && (
        <path d={DETAIL[kind]} fill="none" stroke={dark ? "#fff" : "var(--ink)"} strokeOpacity={dark ? 0.38 : 0.45} strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
      )}
    </svg>
  );
}
