export type AccessoryForm =
  | "sunglasses" | "glasses" | "beanie" | "cap" | "hat" | "scarf" | "gloves" | "belt" | "bowtie" | "necktie" | "watch"
  | "wallet" | "necklace" | "bracelet" | "ring" | "backpack" | "tote" | "bag" | "tag";

// First match wins, so the more telling word comes first: a belt bag is a bag, and a watch cap is a beanie.
const FORMS: [AccessoryForm, RegExp][] = [
  ["sunglasses", /sun ?glass|\bsunnies\b|\baviators?\b|\bwayfarers?\b/i],
  ["glasses", /glasses|spectacles|eyewear|\b(?:optical|eyeglass) frames?\b/i],
  ["backpack", /back ?pack|rucksack|knapsack/i],
  ["tote", /\btotes?\b|shopper/i],
  ["bag", /\bbags?\b|purse|clutch|satchel|brief ?case|duff[el]+|cross-?body|pouch|holdall/i],
  ["beanie", /beanie|toque|watch cap|\b(?:knit|knitted|wool|winter|ski|bobble) (?:hat|cap)\b/i],
  ["cap", /\bcaps?\b|snapback|visor/i],
  ["hat", /\bhats?\b|fedora|panama|trilby|\bberet\b/i],
  ["scarf", /scar(?:f|ves)|shawl|pashmina|bandana|snood|gaiter/i],
  ["gloves", /\bgloves?\b|mittens?/i],
  ["belt", /\bbelts?\b/i],
  ["bowtie", /\bbow[- ]?ties?\b/i],
  ["necktie", /\b(?:neck)?ties?\b(?!-)/i],
  ["watch", /(?:\b|smart|wrist|stop)watch(?:es)?\b|\b(?:fitness|activity) (?:tracker|band)\b|\bfitbit\b/i],
  ["wallet", /wallet|billfold|card ?(?:holder|case)|money clip/i],
  ["necklace", /necklace|pendant|\bchain\b/i],
  ["bracelet", /bracelet|bangle/i],
  ["ring", /\brings?\b/i],
];

/** What an accessory is, from its name. A plain shop tag when the name does not say. */
export const formOf = (name = ""): AccessoryForm => FORMS.find(([, words]) => words.test(name))?.[0] ?? "tag";
