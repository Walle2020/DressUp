import type { ReactNode } from "react";
import type { Sky, Wearable } from "@/lib/stylist/brief";

/** Skin, shade and light for each kind of day. */
const SKINS: Record<Sky, [skin: string, shade: string, light: string]> = {
  freezing: ["#5b8fce", "#3d6ba5", "#a9cbef"],
  cold: ["#3f9aa0", "#2a7378", "#9ad6d5"],
  wet: ["#6a7fb0", "#4a5d8b", "#b6c3e4"],
  mild: ["#6fa84a", "#4e8131", "#bfe09a"],
  warm: ["#e0a02c", "#b67a14", "#f8d988"],
  hot: ["#e2694a", "#b84a2f", "#f8b595"],
};

/** Hue, the chameleon: sits on a clothes rail, takes the colour of the day's weather and wears what it recommends. */
export function Mascot({ sky, wears = [] }: { sky: Sky; wears?: Wearable[] }) {
  const [skin, shade, light] = SKINS[sky];
  const has = (w: Wearable) => wears.includes(w);
  const foot = (x: number, far?: boolean) => has("gloves")
    ? <g key={x}><path d={`M${x - 7} 97 q-1 12 7 12 q8 0 7 -12 z`} fill={far ? "#c98a12" : "#eeb02f"} /><rect x={x - 7.500} y="94" width="15" height="5" rx="2.500" fill="#fff4d8" /></g>
    : <ellipse key={x} cx={x} cy="101" rx="6.500" ry="7.500" fill={far ? shade : skin} />;
  return (
    <svg className="mascot" viewBox="0 0 170 150" aria-hidden="true">
      <g className="sway">
      {has("umbrella") && (
        <g className="held">
          <path d="M92 74 V12" stroke="#3b0d1c" strokeWidth="3" strokeLinecap="round" />
          <path d="M34 38 C38 2 146 2 150 38 q-9.700 -8 -19.300 0 q-9.700 -8 -19.300 0 q-9.700 -8 -19.400 0 q-9.700 -8 -19.300 0 q-9.700 -8 -19.300 0 q-9.700 -8 -19.400 0 z" fill="#b52a45" />
          <path d="M72.700 38 C74 18 84 9 92 9 C100 9 110 18 111.400 38 q-9.700 -8 -19.400 0 q-9.700 -8 -19.300 0 z" fill="#d4475f" />
        </g>
      )}
      {/* Tail, curled like the hook of a hanger. */}
      <path d="M52 84 C30 86 16 98 16 114 C16 130 30 138 41 132 C51 126 49 111 38 111 C30 111 28 120 35 122" fill="none" stroke={skin} strokeWidth="9" strokeLinecap="round" />
      <path d="M17 108 l9 2 M20 126 l7 -5 M35 135 l1 -8 M46 126 l-7 -3" stroke={shade} strokeWidth="2.500" strokeLinecap="round" opacity="0.55" />
      </g>
      <rect x="0" y="103" width="170" height="5" rx="2.500" fill="#3b0d1c" />
      <g className="sway">
      {/* Far legs */}
      <path d="M72 84 L77 99 M107 84 L113 99" stroke={shade} strokeWidth="9" strokeLinecap="round" />
      {foot(78, true)}{foot(114, true)}
      {/* The crest, which a hat covers. */}
      {!has("hat") && <path d="M92 54 C90 42 92 31 98 22 C106 26 116 28 126 32 L112 56 Z" fill={skin} stroke={skin} strokeWidth="3" strokeLinejoin="round" />}
      {/* Body and head in one line */}
      <path d="M46 88 C44 62 66 46 92 49 C96 40 104 33 112 31 C130 28 150 44 153 62 C154 70 148 74 140 75 C130 76 124 78 118 84 C108 95 62 98 46 88 z" fill={skin} />
      <path d="M58 91 C76 96 106 94 118 84 C122 79 128 77 134 76 C120 72 112 80 100 84 C86 88 70 87 58 91 z" fill={light} opacity="0.75" />
      <path d="M56 63 l-3 -6 7 1 l0 -7 7 3 l1 -7 7 4 l3 -6 6 5" fill="none" stroke={shade} strokeWidth="2.600" strokeLinejoin="round" strokeLinecap="round" />
      <g fill={light} opacity="0.7"><circle cx="66" cy="68" r="3.600" /><circle cx="79" cy="62" r="2.800" /><circle cx="80" cy="75" r="3.200" /><circle cx="93" cy="66" r="3.600" /></g>
      {!has("hat") && <path d="M98 22 C94 34 95 46 101 57" fill="none" stroke={shade} strokeWidth="2.600" strokeLinecap="round" />}
      {/* Near legs */}
      <path d="M62 82 L58 99 M100 82 L95 99" stroke={skin} strokeWidth="10" strokeLinecap="round" />
      {foot(58)}{foot(95)}
      {/* Face */}
      <path d="M124 68 C132 71 142 69 149 62" fill="none" stroke={shade} strokeWidth="2.600" strokeLinecap="round" />
      <circle cx="151" cy="55" r="1.300" fill={shade} />
      <circle cx="130" cy="53" r="11.500" fill={shade} /><circle cx="130" cy="53" r="9.500" fill={light} />
      <g className="eye"><circle cx="132" cy="53" r="5.600" fill="#fff" /><circle cx="133.300" cy="53" r="3.500" fill="#16121a" /><circle cx="134.600" cy="51.600" r="1.200" fill="#fff" /></g>
      {has("sunglasses") && <g><path d="M118 49 L104 46" stroke="#16121a" strokeWidth="3" strokeLinecap="round" /><path d="M117 46 h28 q1 17 -13 17 q-15 0 -15 -17 z" fill="#16121a" /><path d="M122 49 l8 0 l-6 8 z" fill="#fff" opacity="0.3" /></g>}
      {has("hat") && (
        <g>
          <path d="M100 42 C98 20 118 12 130 20 C139 26 141 34 140 42 z" fill="#eeb02f" />
          <path d="M112 22 L113 40 M124 19 L126 40" stroke="#c98a12" strokeWidth="2" strokeLinecap="round" />
          <rect x="97" y="36" width="46" height="8.500" rx="4.250" fill="#fff4d8" transform="rotate(3 120 40)" />
          <circle cx="117" cy="14" r="6.500" fill="#fff4d8" />
        </g>
      )}
      {has("bag") && <g><path d="M70 52 q16 -16 30 0" fill="none" stroke="#3b0d1c" strokeWidth="3" /><rect x="64" y="58" width="36" height="24" rx="6" fill="#3b0d1c" /><path d="M64 67 h36" stroke="#fff" strokeOpacity="0.45" strokeWidth="1.500" /></g>}
      </g>
    </svg>
  );
}

/** A friendly word at the top of the day. */
export function Tip({ sky, wears, children }: { sky: Sky; wears?: Wearable[]; children: ReactNode }) {
  return (
    <aside className="tip" aria-label="Tip from Hue">
      <p>{children}</p>
      <Mascot sky={sky} wears={wears} />
    </aside>
  );
}
