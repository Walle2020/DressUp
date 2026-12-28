import { describe, expect, it } from "vitest";
import { CHECK_EVERY_MS, isDue, mailSince } from "./mail";

describe("automatic email checks", () => {
  const now = Date.parse("2026-12-28T12:00:00Z");
  it("starts at once for someone new, then waits between checks", () => {
    expect(isDue({ mailAuto: true, mailCheckedAt: null }, now)).toBe(true);
    expect(isDue({ mailAuto: true, mailCheckedAt: new Date(now - 60_000) }, now)).toBe(false);
    expect(isDue({ mailAuto: true, mailCheckedAt: new Date(now - CHECK_EVERY_MS - 1) }, now)).toBe(true);
  });
  it("never runs when switched off", () => expect(isDue({ mailAuto: false, mailCheckedAt: null }, now)).toBe(false));
  it("looks back three years once, then only since the last complete check", () => {
    expect(mailSince(null)).toBe("newer_than:3y");
    expect(mailSince(new Date(now))).toBe(`after:${Date.parse("2026-12-26T12:00:00Z") / 1000}`);
  });
});
