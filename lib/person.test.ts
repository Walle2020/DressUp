import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { told, type Answerable, type Guessable } from "./person";
import { guessDue } from "./profile-guess";

const person = (told: Answerable[], guessed: Partial<Record<Guessable, string>>) => ({ told, guessed, shopFor: "men", style: "classic" as string | null, spend: "mid", workFormality: 3, runs: "average", ageRange: null as string | null });

describe("answers and guesses", () => {
  it("keeps a guess a guess until it is changed", () => {
    const p = person([], { shopFor: "Men's brands", style: "Chinos" });
    expect(told(p, { shopFor: "men", style: "bold" })).toEqual({ style: "bold", told: ["style"], guessed: { shopFor: "Men's brands" } });
  });
  it("takes any answer to an open question, even when it matches the default", () => {
    expect(told(person([], {}), { runs: "average", ageRange: null })).toEqual({ runs: "average", ageRange: null, told: ["runs", "ageRange"], guessed: {} });
  });
  it("lets someone change their own answer", () => {
    expect(told(person(["style"], {}), { style: null })).toEqual({ style: null, told: ["style"], guessed: {} });
  });
});

describe("when to guess", () => {
  it("waits for enough clothes, then again only when there are clearly more", () => {
    const at = (guessedFrom: number | null, clothes: number, told: Answerable[] = []) => guessDue({ told, guessedFrom }, clothes);
    expect([at(null, 5), at(null, 6), at(6, 10), at(6, 11), at(40, 49), at(40, 50)]).toEqual([false, true, false, true, false, true]);
  });
  it("never guesses over answers", () => {
    expect(guessDue({ told: ["shopFor", "style", "spend", "workFormality"], guessedFrom: null }, 30)).toBe(false);
  });
});
