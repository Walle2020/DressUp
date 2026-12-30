import { SAMPLE } from "@/lib/sample";
import { GarmentArt } from "./garment-art";

const ON_RAIL = [
  "Olive linen shirt", "Camel wool coat", "White Oxford shirt", "Dark jeans", "Burgundy T-shirt", "Cream cable sweater",
  "Denim jacket", "Beige chinos", "Navy merino sweater", "Light blue poplin shirt", "Grey hoodie",
];

/** A wardrobe rail, longer than the screen at both ends. Decoration only. */
export function Rail() {
  return (
    <ul className="rail" aria-hidden="true">
      {ON_RAIL.map((name) => SAMPLE.find((s) => s.name === name)!).map((s) => {
        const clipped = s.kind === "jeans" || s.kind === "trousers";
        return (
          <li key={s.name}>
            <svg className="hanger" viewBox="0 0 100 60">
              <path d={clipped ? "M50 40 V24 C50 17 58 17 58 10 A8 8 0 0 0 42 10 M26 40 H74 M30 40 V52 M70 40 V52" : "M50 38 V24 C50 17 58 17 58 10 A8 8 0 0 0 42 10 M20 56 C34 44 42 40 50 38 C58 40 66 44 80 56"} />
            </svg>
            <GarmentArt {...s} decorative />
          </li>
        );
      })}
    </ul>
  );
}
