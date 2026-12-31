import { expect, it } from "vitest";
import { microsoftPerson, readsMail } from "./microsoft-account";

const PERSONAL = "9188040d-6c67-4c5b-b112-36a304b66dad";
const token = (claims: object) => `x.${Buffer.from(JSON.stringify({ oid: "o1", tid: PERSONAL, name: "Sam", ...claims })).toString("base64url")}.x`;

it("accepts the addresses Microsoft hands out", () => {
  for (const email of ["sam@hotmail.com", "Sam@Outlook.com", "sam@live.co.uk", "sam@hotmail.fr", "sam@outlook.com.br", "sam@msn.com"]) {
    expect(microsoftPerson(token({ email }))?.user, email).toMatchObject({ email: email.toLowerCase(), emailVerified: true });
  }
  expect(microsoftPerson(token({ email: undefined, preferred_username: "sam@live.com" }))?.user.email).toBe("sam@live.com");
});

it("does not let a Microsoft account stand for anyone else's address", () => {
  for (const email of ["sam@gmail.com", "sam@icloud.com", "sam@hotmail.com.evil.example", "sam@nothotmail.com", "sam@outlook.shop", "a@b@hotmail.com", ""]) {
    expect(microsoftPerson(token({ email })), email).toBeNull();
  }
});

it("does not accept work accounts, whose administrator types the address", () => {
  expect(microsoftPerson(token({ email: "sam@outlook.com", tid: "11111111-2222-3333-4444-555555555555" }))).toBeNull();
});

it("does not accept anything it cannot read", () => {
  for (const t of [undefined, "", "x", "x.y.z", token({ email: "sam@live.com", oid: " " })]) expect(microsoftPerson(t)).toBeNull();
});

it("knows whether mail may be read, however Microsoft writes it", () => {
  for (const s of ["openid Mail.Read", "https://graph.microsoft.com/mail.read openid"]) expect(readsMail(s)).toBe(true);
  for (const s of [null, undefined, "", "openid profile", "Mail.ReadBasic"]) expect(readsMail(s)).toBe(false);
});
