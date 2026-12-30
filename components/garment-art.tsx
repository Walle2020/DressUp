import { formOf, type AccessoryForm } from "@/lib/accessories";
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

// Sweatpants gather at the ankle and tie at the waist, and have none of the creases of dress trousers.
const JOGGERS: Record<"joggers", Drawing> = {
  joggers: {
    body: "M30 8 L70 8 C71.500 8 72.500 9 72.700 10.500 C76 34 77 60 74.500 84 C73.500 94 72 100 71.500 105 L71.500 114 C71.500 115.500 70.500 116.500 69 116.500 L59 116.500 C57.500 116.500 56.500 115.500 56.500 114 L56.500 105 C54.500 84 52 62 50 44 C48 62 45.500 84 43.500 105 L43.500 114 C43.500 115.500 42.500 116.500 41 116.500 L31 116.500 C29.500 116.500 28.500 115.500 28.500 114 L28.500 105 C28 100 26.500 94 25.500 84 C23 60 24 34 27.300 10.500 C27.500 9 28.500 8 30 8 Z",
    line: "M27 16.500 L73 16.500 M32 9 L32 16 M37 9 L37 16 M42 9 L42 16 M58 9 L58 16 M63 9 L63 16 M68 9 L68 16 M50 16.500 L50 44 M47.500 13 C46 20 45 26 46 31 M52.500 13 C54 19 55 24 54 28 M31 18 C30.500 26 28.500 32 25.500 37 M69 18 C69.500 26 71.500 32 74.500 37 M28.500 105.500 L43.500 105.500 M56.500 105.500 L71.500 105.500 M32.500 106 L32.500 116 M36 106 L36 116 M39.500 106 L39.500 116 M60.500 106 L60.500 116 M64 106 L64 116 M67.500 106 L67.500 116",
  },
};
const isJoggers = ({ kind, name = "" }: { kind: Kind; name?: string }) => kind === "trousers" && /jogger|sweat ?pant|track ?pant|\bsweats\b/i.test(name);

// What an accessory looks like depends on what it is. Its name decides, in lib/accessories.ts. The handbag is `accessory` above.
const ACCESSORIES = {
  beanie: {
    body: "M19 76 C16 44 29 21 50 21 C71 21 84 44 81 76 Z M13.500 74 C13.500 70 16 67.500 20 67.500 L80 67.500 C84 67.500 86.500 70 86.500 74 L86.500 90 C86.500 94 84 96 80 96 L20 96 C16 96 13.500 94 13.500 90 Z",
    line: "M14 68 L86 68 M23 69 L23 95 M32 69 L32 95 M41 69 L41 95 M50 69 L50 95 M59 69 L59 95 M68 69 L68 95 M77 69 L77 95 M50 22 C40 34 36 50 35 67 M50 22 C60 34 64 50 65 67",
  },
  cap: {
    body: "M25 72 C25 76 28 78 34 78 L86 75.500 C90 75 92 73 92 69 C92 43 79 26 58 26 C37 26 22 43 25 72 Z M28 65 C15 67 3 75 3 83.500 C3 88 8 89.500 14 87.500 C30 82 48 80 67 80.500 C71 80.500 72 77 69 74.500 C57 66 41 63 28 65 Z",
    line: "M58 26 C49 38 46 52 46 65 M58 26 C70 36 77 52 77 75 M28 65 C41 63 57 66 69 74.500 M12 79 C27 72 46 71 60 75 M8 83 C25 75.500 46 74.500 63 78 M54 26 L62 26",
  },
  hat: {
    body: "M28 68 C27 44 33 30 43 30 C47 30 49 33.500 53 33 C57 32.500 58 30 62 31 C70 33 73 48 72 68 Z M4 71 C16 62 84 62 96 71 C93 84 70 89 50 89 C30 89 7 84 4 71 Z",
    line: "M28 66 C40 73 60 73 72 66 M28 57 C40 64 60 64 72 57 M53 33 C52 40 51 46 48 50",
  },
  scarf: {
    body: "M20 31 C20 13 80 13 80 31 C80 46 64 54 50 54 C36 54 20 46 20 31 Z M34 29 C38 36 62 36 66 29 C62 22 38 22 34 29 Z M41 47 L55 50 L48 110 L28 107 Z M50 48 L63 45 L76 102 L57 106 Z",
    line: "M41 50 C47 54 58 54 63 48 M29.500 100 L49 103 M56.500 99 L74.500 95 M34 104 L33 108 M39 105 L38 109 M44 105.500 L43.500 109.500 M62 101 L62.500 105 M67 100 L68 104 M71.500 99 L72.500 103",
    inside: "M34 29 C38 22 62 22 66 29 C62 36 38 36 34 29 Z",
  },
  gloves: {
    side: "M14 106 L13 72 C10 63 8 52 7.500 43 C7.500 38 13.500 37.500 14.200 42.500 L17 57 L16 31 C16 26 22.500 26 22.900 31 L24.300 55 L25.300 27 C25.500 22 32 22 32 27 L31.700 56 L34 34 C34.500 29 40.500 29.500 40.200 34.500 L38.600 62 C40.500 58 42.500 55.500 44.500 54.500 C48 53 49.500 56 47.800 59.500 C44 67 40.500 75 38 81 L38.500 106 C38.500 109.500 14 109.500 14 106 Z",
    body: "M50 0 Z",
    line: "M50 0 Z",
  },
  belt: {
    body: "M8 54 C8 67 92 67 92 54 L92 71 C92 84 8 84 8 71 Z",
    line: "M8.500 57.500 C8.500 70 91.500 70 91.500 57.500 M8.500 68 C8.500 80.500 91.500 80.500 91.500 68",
    inside: "M8 54 C8 42 92 42 92 54 C92 67 8 67 8 54 Z",
  },
  necktie: {
    body: "M41 9 L59 9 L56 23 L44 23 Z M44.500 23 L55.500 23 L64 93 L50 111 L36 93 Z",
    line: "M44 23 L56 23 M41 9 L50 14 L59 9 M50 26 L51 40",
  },
  bowtie: {
    body: "M44 55 L44 67 L20 80 C16 82 13 80 13 75 L13 47 C13 42 16 40 20 42 Z M56 55 L80 42 C84 40 87 42 87 47 L87 75 C87 80 84 82 80 80 L56 67 Z M44 52 L56 52 C58 52 59 53 59 55 L59 67 C59 69 58 70 56 70 L44 70 C42 70 41 69 41 67 L41 55 C41 53 42 52 44 52 Z",
    line: "M41 55 L28 52 M41 67 L28 70 M59 55 L72 52 M59 67 L72 70 M41 53 L41 69 M59 53 L59 69",
  },
  wallet: {
    body: "M17 38 L83 38 C86 38 88 40 88 43 L88 87 C88 90 86 92 83 92 L17 92 C14 92 12 90 12 87 L12 43 C12 40 14 38 17 38 Z",
    line: "M15 41 L85 41 L85 89 L15 89 Z M12 58 L58 58 C62 58 62 72 58 72 L12 72",
  },
  backpack: {
    body: "M23 42 C23 23 35 16 50 16 C65 16 77 23 77 42 L81 100 C81 106 78 109 72 109 L28 109 C22 109 19 106 19 100 Z",
    line: "M28 72 L72 72 L74 101 L26 101 Z M24 44 C36 54 64 54 76 44 M28 79 L72 79 M50 51 L50 60 M22 60 L19.500 98 M78 60 L80.500 98",
  },
  tote: {
    body: "M15 46 L85 46 L89 107 C89 109 87.500 110 85.500 110 L14.500 110 C12.500 110 11 109 11 107 Z",
    line: "M15 52 L85 52 M31 46 L31 60 L38 60 L38 46 M62 46 L62 60 L69 60 L69 46",
  },
  tag: {
    body: "M50 24 L73 42 L73 98 C73 101 71 103 68 103 L32 103 C29 103 27 101 27 98 L27 42 Z",
    line: "M31 44 L50 29 L69 44 L69 99 L31 99 Z",
  },
} satisfies Partial<Record<AccessoryForm, Drawing>>;

export const isDark = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));
  return 0.3 * r + 0.59 * g + 0.11 * b < 118;
};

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
        <clipPath id="worn-tucked"><path d="M0 -36 H130 V130 H89 V86 H41 V130 H0 Z" /></clipPath>
        <clipPath id="worn-under"><path d="M0 -36 H130 V130 H89 V96.500 H41 V130 H0 Z" /></clipPath>
        {Object.entries(METAL).map(([k, [light, mid, deep]]) => <linearGradient key={k} id={`metal-${k}`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={light} /><stop offset="0.45" stopColor={mid} /><stop offset="0.7" stopColor={light} /><stop offset="1" stopColor={deep} /></linearGradient>)}
        <linearGradient id="lens-dark" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#1d2622" /><stop offset="1" stopColor="#56675c" /></linearGradient>
        <radialGradient id="floor"><stop offset="0" stopColor="#1c0d16" stopOpacity="0.4" /><stop offset="1" stopColor="#1c0d16" stopOpacity="0" /></radialGradient>
      </defs>
    </svg>
  );
}

interface Shown { kind: Kind; color: Color; hex?: string | null; pattern?: Pattern; name?: string }

const METAL = { gold: ["#f1d793", "#c79a3f", "#8d6722"], silver: ["#f6f7f9", "#b9bec6", "#7b818b"] };
const SEE_THROUGH = /crystal|clear|transparent|translucent/i;

/** Glasses, watches and jewellery: hard, shiny things that the cloth shading does not suit. */
function Hard({ form, fill, name }: { form: AccessoryForm; fill: string; name: string }) {
  const [r, g, b] = [1, 3, 5].map((at) => parseInt(fill.slice(at, at + 2), 16));
  const metal = /gold|brass/i.test(name) || (!/silver|steel/i.test(name) && r - b > 60 && r > 150) ? METAL.gold : METAL.silver;
  const shine = `metal-${metal === METAL.gold ? "gold" : "silver"}`;
  if (form === "sunglasses" || form === "glasses") {
    const aviator = /aviator/i.test(name);
    const wire = aviator || /\b(?:wire|metal|rimless|titanium|gold|silver)\b/i.test(name);
    const rim = wire ? `url(#${shine})` : fill;
    const lens = aviator ? "M12 50 C20 46 36 46 43 50 C45 60 42 76 30 79 C17 80 10 66 12 50 Z"
      : /round|oval/i.test(name) ? "M44 62 A16.500 16.500 0 1 1 11 62 A16.500 16.500 0 1 1 44 62 Z"
        : "M14 49 C22 47 36 47 42 49 C44.500 50 44.500 53 44 57 C43 69 39 75.500 28 75.500 C17 75.500 12.500 69 11.500 57 C11 53 11.500 50 14 49 Z";
    const half = (
      <>
        <path d="M12 53 C8 51 6.500 47 8 41 L11 33" fill="none" stroke={rim} strokeWidth={wire ? 1.8 : 3.6} strokeLinecap="round" opacity="0.72" />
        <path d={lens} fill={form === "sunglasses" ? "url(#lens-dark)" : "#fff"} fillOpacity={form === "sunglasses" ? 0.94 : 0.55} />
        <path d="M17 66 L31 50 L37 50 L20 71 Z" fill="#fff" opacity={form === "sunglasses" ? 0.13 : 0.6} />
        <path d={lens} fill="none" stroke={rim} strokeWidth={wire ? 2 : 4.2} strokeOpacity={!wire && SEE_THROUGH.test(name) ? 0.72 : 1} strokeLinejoin="round" />
        {!wire && <path d={lens} fill="none" stroke="#fff" strokeOpacity="0.28" strokeWidth="0.8" transform="translate(-0.500 -1.100)" />}
      </>
    );
    return (
      <>
        <ellipse cx="50" cy="84" rx="40" ry="3" fill="url(#floor)" opacity="0.6" />
        <path d={aviator ? "M42 50 C47 47.500 53 47.500 58 50 M43 57 C47 53.500 53 53.500 57 57" : "M43.500 56 C46 51.500 54 51.500 56.500 56"} fill="none" stroke={rim} strokeWidth={wire ? 1.900 : 4} strokeLinecap="round" />
        {half}
        <g transform="matrix(-1 0 0 1 100 0)">{half}</g>
      </>
    );
  }
  if (form === "watch" && /smart|apple|fitness|activity|fitbit|garmin/i.test(name)) {
    return (
      <>
        <path d="M37 46 L40.500 9 C40.700 6.500 42 5 44.500 5 L55.500 5 C58 5 59.300 6.500 59.500 9 L63 46 Z M37 74 L40.500 111 C40.700 113.500 42 115 44.500 115 L55.500 115 C58 115 59.300 113.500 59.500 111 L63 74 Z" fill={fill} stroke="#000" strokeOpacity="0.2" strokeWidth="0.5" />
        <path d="M43 12 L41 40 M43 108 L41 80" stroke="#fff" strokeOpacity="0.22" strokeWidth="1.4" strokeLinecap="round" />
        <path d="M50 90 V90.1 M50 96 V96.1 M50 102 V102.1" stroke="#000" strokeOpacity="0.45" strokeWidth="2.4" strokeLinecap="round" />
        <rect x="68" y="53" width="3.500" height="8" rx="1.700" fill="url(#metal-silver)" />
        <rect x="31" y="38" width="38" height="44" rx="11" fill="#2c2d32" stroke="#6d7078" strokeWidth="1" />
        <rect x="34" y="41" width="32" height="38" rx="8.500" fill="#08080a" />
        <circle cx="50" cy="60" r="10.500" fill="none" stroke="#2f3a34" strokeWidth="3" />
        <path d="M50 49.500 A10.500 10.500 0 1 1 40.500 64.500" fill="none" stroke="#7fd18b" strokeWidth="3" strokeLinecap="round" />
        <path d="M36 50 C36 45 39 43 43 43 L52 43 L38 66 L36 66 Z" fill="#fff" opacity="0.09" />
      </>
    );
  }
  if (form === "watch") {
    const strap = /steel|metal|bracelet|link/i.test(name) && !/strap|leather/i.test(name) ? `url(#${shine})` : fill;
    return (
      <>
        <path d="M39 44 L41 8 C41 6 42 5 44 5 L56 5 C58 5 59 6 59 8 L61 44 Z M39 76 L41 112 C41 114 42 115 44 115 L56 115 C58 115 59 114 59 112 L61 76 Z" fill={strap} stroke="#000" strokeOpacity="0.16" strokeWidth="0.5" />
        <path d="M43 10 V40 M43 80 V110 M57 10 V40 M57 80 V110" stroke="#fff" strokeOpacity="0.35" strokeWidth="0.6" strokeDasharray="1.600 1.200" />
        <rect x="71" y="57" width="4.500" height="6" rx="1.400" fill={`url(#${shine})`} />
        <circle cx="50" cy="60" r="22.500" fill={`url(#${shine})`} stroke="#000" strokeOpacity="0.2" strokeWidth="0.5" />
        <circle cx="50" cy="60" r="18.500" fill="#fbfaf7" stroke="#000" strokeOpacity="0.25" strokeWidth="0.6" />
        <circle cx="50" cy="60" r="15.500" fill="none" stroke="#2b2b30" strokeWidth="2" strokeDasharray="0.700 7.416" />
        <path d="M50 60 L42.500 53.500 M50 60 L58.500 49.500" stroke="#2b2b30" strokeWidth="1.500" strokeLinecap="round" />
      </>
    );
  }
  const band = { fill: "none", stroke: `url(#${shine})` };
  if (form === "necklace") return <><path d="M20 22 C22 66 40 84 50 86 C60 84 78 66 80 22" {...band} strokeWidth="2.200" strokeDasharray="2.600 1" /><circle cx="50" cy="93" r="6.500" fill={`url(#${shine})`} stroke="#000" strokeOpacity="0.2" strokeWidth="0.5" /></>;
  return <><ellipse cx="50" cy="64" rx={form === "ring" ? 22 : 34} ry={form === "ring" ? 23 : 22} {...band} strokeWidth={form === "ring" ? 6 : 5} /><ellipse cx="50" cy="63" rx={form === "ring" ? 23 : 35} ry={form === "ring" ? 24 : 23} fill="none" stroke="#fff" strokeOpacity="0.5" strokeWidth="0.8" /></>;
}

/** One garment laid flat in its 100 by 120 box. */
function Drawing({ kind, color, hex, pattern = "plain", name = "" }: Shown) {
  const form = kind === "accessory" ? formOf(name) : null;
  const fill = hex ?? COLORS[color].hex;
  if (form && form !== "bag" && !(form in ACCESSORIES)) return <Hard form={form} fill={fill} name={name} />;
  const joggers = isJoggers({ kind, name });
  const cloth = joggers ? "joggers" : form && form !== "bag" ? form : kind;
  const { side, body, inside }: Drawing = form && form in ACCESSORIES ? ACCESSORIES[form as keyof typeof ACCESSORIES] : joggers ? JOGGERS.joggers : DRAWINGS[kind];
  const dark = isDark(fill);
  const tone = dark ? "light" : "dark"; // of the print, so it shows up on the cloth
  const edge = { stroke: "#000", strokeOpacity: dark ? 0.3 : 0.14, strokeWidth: 0.4, strokeLinejoin: "round" as const };
  const print = pattern !== "plain" && `url(#p-${pattern}-${tone})`;
  const sleeve = side && <><path d={side} fill={fill} {...edge} />{print && pattern !== "graphic" && <path d={side} fill={print} />}</>;
  const rollNeck = isHighNeck({ kind, name });
  return (
    <g>
      {sleeve}
      {sleeve && <g transform="matrix(-1 0 0 1 100 0)">{sleeve}</g>}
      {inside && <path d={inside} fill={fill} />}
      <path d={body} fill={fill} {...edge} />
      {print && <path d={body} fill={print} />}
      {form === "bag" && <path d="M34 48 V34 C34 14 66 14 66 34 V48" fill="none" stroke={fill} strokeWidth="4" />}
      {form === "tote" && <path d="M34.500 48 C33 6 67 6 65.500 48" fill="none" stroke={fill} strokeWidth="3.600" />}
      {form === "backpack" && <path d="M43 17 C43 8 57 8 57 17" fill="none" stroke={fill} strokeWidth="3" />}
      {form === "tag" && <><circle cx="50" cy="37" r="3" fill="#fff" /><path d="M50 37 C46 26 58 22 54 10" fill="none" stroke="#8a8a92" strokeWidth="1" /></>}
      {kind === "sneakers" && <path d="M7.5 80 L92 80 L92 88 L8 88 Z" fill="#fff" fillOpacity="0.85" />}
      {/* Folds, seams and weave, from scripts/cloth.py. */}
      <image href={`/cloth/${cloth}.webp`} width="100" height="120" />
      {form === "belt" && <><rect x="40" y="60" width="20" height="23" rx="3.500" fill="none" stroke="url(#metal-silver)" strokeWidth="3.400" /><path d="M41 71.500 L59 71.500" stroke="url(#metal-silver)" strokeWidth="2.400" /></>}
      {rollNeck && (
        <>
          <path d="M36 24 C36.500 17 37.500 12 39 8.500 C45 6 55 6 61 8.500 C62.500 12 63.500 17 64 24 C58 30.500 42 30.500 36 24 Z" fill={fill} {...edge} />
          <path d="M36 24 C42 30.500 58 30.500 64 24 L63.500 20 C57 26 43 26 36.500 20 Z" fill="#000" fillOpacity="0.16" />
          <path d="M39 8.500 C45 11.500 55 11.500 61 8.500 C55 6 45 6 39 8.500 Z" fill="#000" fillOpacity="0.3" />
          <path d="M43 12 V25 M50 12.500 V26.500 M57 12 V25" fill="none" stroke="#000" strokeOpacity="0.1" strokeWidth="0.7" />
        </>
      )}
    </g>
  );
}

/** A garment's own picture, or a drawing of it when there is none or it no longer loads.
 * Something spotted in the owner's photos shows cut out, or drawn: a tile is for the garment, not for the person wearing it.
 * `decorative` is for pictures with the name written beside them. */
export function GarmentArt({ imageUrl, cutout, picture, decorative, name, ...shown }: Shown & { imageUrl?: string | null; cutout?: string | null; picture?: string | null; decorative?: boolean }) {
  const label = decorative ? "" : name ?? KINDS[shown.kind].label;
  const drawing = (
    <svg className="garment-art" viewBox="0 0 100 120" role="img" aria-label={label}>
      <Drawing {...shown} name={name} />
    </svg>
  );
  // A real picture first, then one made by AI, then the drawing.
  const standIn = picture ? <Photo src={picture} alt={label}>{drawing}</Photo> : drawing;
  if (imageUrl?.startsWith("/api/picture/")) return cutout ? <Photo src={cutout} alt={label} cut>{standIn}</Photo> : standIn;
  return imageUrl ? <Photo src={imageUrl} alt={label}>{standIn}</Photo> : standIn;
}
