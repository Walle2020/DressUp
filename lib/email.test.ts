import { describe, expect, it } from "vitest";
import { receiptText, trustedImage, sentOn } from "./email";

const encode = (s: string) => ({ data: Buffer.from(s).toString("base64url") });
const html = `<style>.x{}</style><p>Thanks for your order</p>
<table><tr><td><img src="https://cdn.shop.example/navy.jpg?w=200&amp;h=300" alt="Sweater"></td><td><a href="https://track.example/abc">Merino sweater – café</a></td></tr></table>`;

it("prefers the HTML part, however deeply nested, and drops link addresses", () => {
  const text = receiptText({
    mimeType: "multipart/mixed",
    parts: [{ mimeType: "multipart/alternative", parts: [
      { mimeType: "text/plain", body: encode("View in browser") },
      { mimeType: "text/html", body: encode(html) },
    ] }],
  });
  expect(text).toContain("Merino sweater – café");
  expect(text).toContain("https://cdn.shop.example/navy.jpg?w=200&h=300");
  expect(text).not.toContain("track.example");
  expect(text).not.toContain(".x{}");
});

it("falls back to plain text, and to nothing", () => {
  expect(receiptText({ mimeType: "text/plain", body: encode("1x Navy polo") })).toBe("1x Navy polo");
  expect(receiptText({ mimeType: "application/pdf" })).toBe("");
});

it("only trusts secure image addresses that were in the email", () => {
  const source = "[image https://a.example/1.jpg] [image http://a.example/2.jpg]";
  expect(trustedImage("https://a.example/1.jpg", source)).toBe("https://a.example/1.jpg");
  expect(trustedImage("http://a.example/2.jpg", source)).toBeNull();
  expect(trustedImage("https://evil.example/x.jpg", source)).toBeNull();
  expect(trustedImage(null, source)).toBeNull();
});

it("survives deliberately nested HTML", () => {
  const start = performance.now();
  receiptText({ mimeType: "text/html", body: encode("<div>".repeat(150_000) + "x") });
  expect(performance.now() - start).toBeLessThan(3000);
});

describe("when an email was sent", () => {
  const received = Date.parse("2026-12-30T12:00:00Z");
  it("goes by the email's own date, however late it was copied in", () => {
    expect(sentOn("Tue, 4 Mar 2025 09:12:00 -0500", received)).toBe("2025-03-04");
  });
  it("falls back to when it arrived", () => {
    for (const bad of [undefined, "", "not a date", "Fri, 1 Jan 2038 00:00:00 +0000"]) expect(sentOn(bad, received)).toBe("2026-12-30");
  });
});
