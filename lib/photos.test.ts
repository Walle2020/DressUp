import { describe, expect, it } from "vitest";
import { alreadyHave, cropArea, newest, readingSize, samePicture, takenAt, THUMB } from "./photos";

describe("photos", () => {
  it("shrinks to a size the reader leaves alone, keeping the shape", () => {
    for (const [w, h] of [[4032, 3024], [3024, 4032], [1170, 2532], [6000, 1000], [3000, 3000], [400, 300]]) {
      const size = readingSize(w, h);
      expect(Math.ceil(size.width / 28) * Math.ceil(size.height / 28)).toBeLessThanOrEqual(1568);
      expect(Math.max(size.width, size.height)).toBeLessThanOrEqual(1568);
      expect(size.width / size.height).toBeCloseTo(w / h, 1);
    }
    expect(readingSize(400, 300)).toEqual({ width: 400, height: 300 });
  });

  it("maps a box back onto the original with a little room, inside the edges", () => {
    const read = { width: 1000, height: 500 };
    const original = { width: 4000, height: 2000 };
    expect(cropArea([100, 100, 300, 200], read, original)).toEqual({ x: 360, y: 380, width: 880, height: 440 });
    expect(cropArea([0, 0, 1000, 500], read, original)).toEqual({ x: 0, y: 0, width: 4000, height: 2000 });
  });

  it("gives up on boxes that make no sense", () => {
    const size = { width: 1000, height: 500 };
    for (const box of [[0, 0, 0, 0], [300, 100, 200, 400], [2000, 2000, 2500, 2500], [NaN, 0, 5, 5]] as const) expect(cropArea([...box], size, size)).toBeNull();
  });
});

describe("repeats", () => {
  const shot = (paint: (x: number, y: number) => number) => {
    const p = new Uint8ClampedArray(THUMB * THUMB * 4);
    for (let y = 0; y < THUMB; y++) for (let x = 0; x < THUMB; x++) p.fill(paint(x, y), (y * THUMB + x) * 4, (y * THUMB + x) * 4 + 3);
    return p;
  };
  const room = (x: number, y: number) => 90 + x * 4 + y * 3;
  const shirt = (x: number, y: number) => x >= 6 && x <= 9 && y >= 5 && y <= 8;

  it("treats a second press of the shutter as the same photo", () => {
    expect(samePicture(shot(room), shot((x, y) => room(x, y) + ((x + y) % 3) - 1))).toBe(true);
  });
  it("keeps two mirror photos in the same room when only the shirt changed", () => {
    expect(samePicture(shot(room), shot((x, y) => (shirt(x, y) ? 40 : room(x, y))))).toBe(false);
  });

  const have = (id: string, over = {}) => ({ id, name: "White T-shirt", kind: "tshirt" as const, color: "white" as const, pattern: "plain" as const, source: "photo", ...over });
  const item = { name: "Plain white tee", kind: "tshirt" as const, color: "white" as const, pattern: "plain" as const, sameAs: null };
  it("joins the same garment found by two batches at once", () => {
    expect(alreadyHave(item, [have("new")], new Set())?.id).toBe("new");
  });
  it("trusts the reader when it saw the garment and said this is another", () => {
    expect(alreadyHave(item, [have("old")], new Set(["old"]))).toBeUndefined();
    expect(alreadyHave({ ...item, sameAs: "old" }, [have("old")], new Set(["old"]))?.id).toBe("old");
  });
  it("does not join different patterns, or guess about something from a receipt", () => {
    expect(alreadyHave(item, [have("a", { pattern: "striped" }), have("b", { source: "gmail" })], new Set())).toBeUndefined();
  });
});

describe("the newest photos", () => {
  const photo = (taken: string | null, lastModified: number) => Object.assign(new Blob([`Exif junk ${taken ? `2026:12:01 10:00:00 ${taken}` : ""} more`]), { lastModified });
  it("goes by the camera's date, then the file's", async () => {
    const files = [photo("2024:05:01 09:30:00", 9e12), photo("2026:11:20 08:00:00", 0), photo(null, Date.UTC(2025, 5, 1)), photo("2026:10:02 08:00:00", 0)];
    const best = await newest(files, 3);
    expect(best.map((f) => files.indexOf(f))).toEqual([1, 3, 2]);
  });
  it("leaves a choice within the limit in its own order", async () => {
    const files = [photo("2020:01:01 00:00:00", 0), photo("2026:01:01 00:00:00", 0)];
    expect(await newest(files)).toBe(files);
  });
  it("finds no date where there is none", () => expect(takenAt(new Uint8Array([1, 2, 3]))).toBeNull());
});
