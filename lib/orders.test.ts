import { describe, expect, it } from "vitest";
import { appleNames, appPassword, isMailRef, isOrder, mentionsClothes, worthReading } from "./orders";

describe("order emails", () => {
  it("finds orders and returns, however the shop words them", () => {
    for (const s of ["Your Acme order is confirmed", "Thank you for your purchase", "Order confirmation #123", "We got your order", "Your return is complete", "Your refund is on its way", "Order cancelled", "Receipt from Acme"]) expect(isOrder(s), s).toBe(true);
  });
  it("leaves out shipping notices and everything else", () => {
    for (const s of ["Your order has shipped, thank you", "Your order was delivered", "In order to continue", "Borders confirmed", "Lunch on Friday?"]) expect(isOrder(s), s).toBe(false);
  });
  it("needs a garment, as a whole word", () => {
    expect(mentionsClothes("1 x Merino Sweater, navy")).toBe(true);
    expect(mentionsClothes("T-shirt x2")).toBe(true);
    expect(mentionsClothes("Ship to this address: 2 pizzas")).toBe(false);
  });
});

it("skips mail that was sent, deleted or junk", () => {
  const folder = (name: string, specialUse?: string, ...flags: string[]) => worthReading({ name, specialUse, flags: new Set(flags) });
  expect(folder("INBOX", "\\Inbox")).toBe(true);
  expect(folder("Shopping")).toBe(true);
  for (const f of [folder("Deleted Messages"), folder("Sent Messages"), folder("Papierkorb", "\\Trash"), folder("Folders", undefined, "\\Noselect")]) expect(f).toBe(false);
});

describe("signing in to iCloud Mail", () => {
  it("takes an app-specific password with or without dashes", () => {
    for (const p of ["abcd-efgh-ijkl-mnop", " abcdefghijklmnop ", "abcd efgh ijkl mnop", "abcd\u2013efgh\u2013ijkl\u2013mnop"]) expect(appPassword(p)).toBe("abcd-efgh-ijkl-mnop");
  });
  it("never takes a normal Apple password", () => {
    for (const p of ["Abcdefghijklmn12", "Sunshine2024!", "abcd-efgh-ijkl", ""]) expect(appPassword(p)).toBeNull();
  });
  it("tries the short name first", () => {
    expect(appleNames("sam@icloud.com")).toEqual(["sam", "sam@icloud.com"]);
    expect(appleNames("sam@example.com")).toEqual(["sam@example.com"]);
  });
  it("checks what the browser sends back", () => {
    const ref = { key: `icloud:${"a".repeat(40)}`, folder: "INBOX", uid: 7 };
    expect(isMailRef(ref)).toBe(true);
    for (const bad of [null, "x", { ...ref, uid: "1:*" }, { ...ref, key: "18c" }, { ...ref, folder: "" }]) expect(isMailRef(bad)).toBe(false);
  });
});
