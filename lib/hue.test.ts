import { expect, it } from "vitest";
import { LINES, lineAt, type Job } from "./hue";

it("says something different each turn, wherever it starts", () => {
  for (const job of Object.keys(LINES) as Job[]) for (const seed of [0, 0.37, 0.999]) {
    const said = LINES[job].map((_, turn) => lineAt(job, seed, turn).says);
    expect(new Set(said).size).toBe(LINES[job].length);
    expect(lineAt(job, seed, LINES[job].length).says).toBe(said[0]);
  }
});

it("changes colour with every line", () => {
  for (const lines of Object.values(LINES)) lines.forEach((l, i) => expect(l.sky).not.toBe(lines[(i + 1) % lines.length].sky));
});
