import { expect, it } from "vitest";
import { formOf } from "./accessories";

it.each([
  ["Dark-framed eyeglasses", "glasses"], ["Beige crystal square sunglasses", "sunglasses"], ["Gold-framed aviator sunglasses", "sunglasses"],
  ["Slate blue cap with yellow logo", "cap"], ["Dark olive knit beanie", "beanie"], ["Navy watch cap", "beanie"], ["Straw sun hat", "hat"],
  ["Cream oversized tote", "tote"], ["Black belt bag", "bag"], ["Brown leather belt", "belt"], ["Tie-dye bandana", "scarf"], ["Navy silk tie", "necktie"],
  ["Black bow tie", "bowtie"], ["Steel watch", "watch"], ["Earring set", "tag"], ["", "tag"],
  ["Black smartwatch", "watch"],
  ["Silver wristwatch", "watch"],
  ["Black swatch print scarf", "scarf"],
])("draws %s as %s", (name, form) => expect(formOf(name)).toBe(form));
