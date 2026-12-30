import type { Sky, Wearable } from "@/lib/stylist/brief";

export type Job = "mail" | "receipt" | "photos" | "outfits" | "shop";
interface Line { says: string; sky: Sky; wears?: Wearable[] }

/** What Hue says while someone waits. Each is true of the job in hand, and none guesses how long is left. */
export const LINES: Record<Job, Line[]> = {
  mail: [
    { says: "I'm working on building your wardrobe.", sky: "mild" },
    { says: "Reading your receipts, so you don't have to.", sky: "cold" },
    { says: "Skipping the takeaway orders. I'm only here for the clothes.", sky: "hot", wears: ["sunglasses"] },
    { says: "Checking what you sent back.", sky: "wet", wears: ["bag"] },
    { says: "Sorting the shirts from the sweaters.", sky: "freezing", wears: ["hat"] },
    { says: "Hanging everything up neatly.", sky: "warm" },
  ],
  receipt: [
    { says: "Reading the small print.", sky: "cold" },
    { says: "Finding the clothes in there.", sky: "warm", wears: ["bag"] },
  ],
  photos: [
    { says: "I'm working on building your wardrobe.", sky: "mild" },
    { says: "Getting to know your style.", sky: "hot", wears: ["sunglasses"] },
    { says: "Looking past the scenery, straight at the clothes.", sky: "warm" },
    { says: "Checking I don't count anything twice.", sky: "wet" },
    { says: "Adding the good stuff. So, all of it.", sky: "cold", wears: ["bag"] },
    { says: "Hats count too. I should know.", sky: "freezing", wears: ["hat"] },
  ],
  outfits: [
    { says: "I'm making you look great.", sky: "mild" },
    { says: "Trying things on for you.", sky: "warm", wears: ["sunglasses"] },
    { says: "Making sure nothing clashes.", sky: "cold" },
    { says: "Finding two that suit the day.", sky: "hot" },
  ],
  shop: [
    { says: "I'm checking the racks for you.", sky: "warm", wears: ["bag"] },
    { says: "Leaving out anything with bad reviews.", sky: "cold" },
    { says: "Making sure these are really your thing.", sky: "mild", wears: ["sunglasses"] },
  ],
};

/** The line to show, starting somewhere new each time and never repeating one straight away. `seed` is from 0 up to 1. */
export const lineAt = (job: Job, seed: number, turn: number): Line => LINES[job][(Math.floor(seed * LINES[job].length) + turn) % LINES[job].length];
