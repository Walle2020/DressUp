import { boolean, date, index, integer, jsonb, pgTable, primaryKey, real, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import type { GoogleApp } from "../composio";
import type { Quota } from "../quota";
import type { AgeRange, SpendKey, StyleKey, Answerable, Guessable } from "../person";
import type { Felt, Reason } from "../stylist/learn";
import type { OccasionKey } from "../stylist/occasion";
import type { Color, Kind, Pattern } from "../wardrobe";

const createdAt = timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updatedAt = timestamp("updated_at", { withTimezone: true }).notNull().defaultNow();

// Better Auth tables. Property names must match Better Auth's field names.
export const user = pgTable("user", {
  id: text().primaryKey(),
  name: text().notNull(),
  email: text().notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text(),
  isAnonymous: boolean("is_anonymous").default(false),
  createdAt,
  updatedAt,
});

const userId = () => text("user_id").notNull().references(() => user.id, { onDelete: "cascade" });

export const session = pgTable("session", {
  id: text().primaryKey(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  token: text().notNull().unique(),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  userId: userId(),
  createdAt,
  updatedAt,
}, (t) => [index("session_user_idx").on(t.userId)]);

export const account = pgTable("account", {
  id: text().primaryKey(),
  accountId: text("account_id").notNull(),
  providerId: text("provider_id").notNull(),
  userId: userId(),
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  idToken: text("id_token"),
  accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
  refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }),
  scope: text(),
  /** What Google granted last time. Better Auth leaves `scope` as it was when someone signs in again. */
  granted: text(),
  password: text(),
  createdAt,
  updatedAt,
}, (t) => [index("account_user_idx").on(t.userId)]);

export const verification = pgTable("verification", {
  id: text().primaryKey(),
  identifier: text().notNull(),
  value: text().notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt,
  updatedAt,
}, (t) => [index("verification_identifier_idx").on(t.identifier)]);

/** Tries that are limited by the hour, such as asking for sign-in codes (`lib/limit.ts`). Scrambled, and cleared after a day. */
export const codeRequest = pgTable("code_request", {
  id: integer().primaryKey().generatedAlwaysAsIdentity(),
  key: text().notNull(),
  at: timestamp({ withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("code_request_key_idx").on(t.key, t.at)]);

// DressUp tables.

/** Gmail and Calendar accounts held by Composio. Google tokens are never stored here. */
export const connection = pgTable("connection", {
  userId: userId(),
  app: text().$type<GoogleApp>().notNull(),
  /** In use. Set only once the account is known to be this person's. */
  accountId: text("account_id"),
  /** Started, but not yet approved and checked. */
  pendingId: text("pending_id"),
  createdAt,
}, (t) => [primaryKey({ columns: [t.userId, t.app] })]);

/** How much each person has had the AI read, by calendar month. */
export const aiUse = pgTable("ai_use", {
  userId: userId(),
  month: text().notNull(),
  kind: text().$type<Quota>().notNull(),
  used: integer().notNull(),
}, (t) => [primaryKey({ columns: [t.userId, t.month, t.kind] })]);

export const profile = pgTable("profile", {
  userId: userId().primaryKey(),
  city: text(),
  latitude: real(),
  longitude: real(),
  timezone: text().notNull().default("UTC"),
  units: text().$type<"C" | "F">().notNull().default("F"),
  workFormality: integer("work_formality").notNull().default(3),
  // Which department's clothes this person wears.
  shopFor: text("shop_for").$type<"men" | "women" | "all">().notNull().default("all"),
  ageRange: text("age_range").$type<AgeRange>(),
  runs: text().$type<"cold" | "average" | "hot">().notNull().default("average"),
  style: text().$type<StyleKey>(),
  /** What they usually spend. Until they say, a default is used. */
  spend: text().$type<SpendKey>(),
  /** Which answers they gave themselves. */
  told: jsonb().$type<Answerable[]>().notNull().default([]),
  /** Which were worked out from their clothes instead, and what showed it. */
  guessed: jsonb().$type<Partial<Record<Guessable, string>>>().notNull().default({}),
  /** How many clothes the last guess was based on. */
  guessedFrom: integer("guessed_from"),
  /** Two-letter country, so shops that don't deliver there are left out. */
  country: text(),
  /** No longer read. Kept so that the version of the site being replaced still works during a deploy. */
  onboarded: boolean().notNull().default(false),
  /** Whether order emails are read without being asked. */
  mailAuto: boolean("mail_auto").notNull().default(true),
  /** The last check, whether or not it finished. */
  mailCheckedAt: timestamp("mail_checked_at", { withTimezone: true }),
  /** Everything before this has been read. Later checks start here. */
  mailThrough: timestamp("mail_through", { withTimezone: true }),
});

export const garment = pgTable("garment", {
  id: text().primaryKey(),
  userId: userId(),
  name: text().notNull(),
  brand: text(),
  kind: text().$type<Kind>().notNull(),
  color: text().$type<Color>().notNull(),
  pattern: text().$type<Pattern>().notNull().default("plain"),
  warmth: real().notNull(),
  formality: real().notNull(),
  waterproof: boolean().notNull().default(false),
  /** False for clothes with one purpose, such as cycling shoes. */
  everyday: boolean().notNull().default(true),
  /** The actual shade. Null until it has been worked out (`lib/understand.ts`). */
  hex: text(),
  /** The second colour of a print, or empty. Null until compared with the shop's picture (`lib/shade.ts`). */
  accent: text(),
  imageUrl: text("image_url"),
  /** The garment alone, cut from `imageUrl` when that is the owner's own photo. Null until tried, empty when it did not come out well. */
  cutout: text("cutout"),
  /** A realistic picture made by AI, for clothes that would otherwise be a drawing (`lib/studio.ts`). Null until made, empty when the owner prefers the drawing. */
  picture: text(),
  pictureTries: integer("picture_tries").notNull().default(0),
  pictureAt: timestamp("picture_at", { withTimezone: true }),
  /** Why the last attempt failed: the gateway's status code, or a word. */
  pictureProblem: text("picture_problem"),
  source: text().$type<"gmail" | "receipt" | "photo" | "manual" | "sample">().notNull(),
  // Imports arrive as "review": an order can be a gift or a return, so the owner confirms each one.
  // "returned" is a return whose purchase has not been read yet. It is never shown.
  status: text().$type<"review" | "owned" | "returned">().notNull(),
  purchasedOn: date("purchased_on"),
  returnedOn: date("returned_on"),
  // The shop's own words, used to match returns to purchases and to spot duplicates.
  product: text(),
  shade: text(),
  orderNumber: text("order_number"),
  /** How many of the owner's photos it appears in: evidence that it is worn, not just bought. */
  seen: integer().notNull().default(0),
  /** Similar clothes the owner said are not this one, so it is not asked again. */
  apart: jsonb().$type<string[]>().notNull().default([]),
  createdAt,
}, (t) => [index("garment_user_idx").on(t.userId, t.status)]);

export const wear = pgTable("wear", {
  userId: userId(),
  day: date().notNull(),
  garmentIds: jsonb("garment_ids").$type<string[]>().notNull(),
  /** How it was to wear, asked the next time the owner opens Today. */
  felt: text().$type<Felt>(),
}, (t) => [uniqueIndex("wear_user_day_idx").on(t.userId, t.day)]);

/** Outfits someone turned down, and why. The stylist learns from these. */
export const verdict = pgTable("verdict", {
  id: text().primaryKey(),
  userId: userId(),
  day: date().notNull(),
  occasion: text().$type<OccasionKey>().notNull(),
  garmentIds: jsonb("garment_ids").$type<string[]>().notNull(),
  reason: text().$type<Reason>().notNull(),
  /** The piece to blame, when the reason is a single item. */
  garmentId: text("garment_id"),
  createdAt,
}, (t) => [index("verdict_user_idx").on(t.userId, t.day)]);

/** Visits sent to shops, to see what earns. No product or price is kept. */
export const shopClick = pgTable("shop_click", {
  id: text().primaryKey(),
  userId: userId(),
  kind: text().$type<Kind>().notNull(),
  shop: text().notNull(),
  promoted: boolean().notNull(),
  createdAt,
});

export const importedEmail = pgTable("imported_email", {
  userId: userId(),
  messageId: text("message_id").notNull(),
  createdAt,
}, (t) => [primaryKey({ columns: [t.userId, t.messageId] })]);

export type Garment = typeof garment.$inferSelect;
export type Verdict = typeof verdict.$inferSelect;
export type Profile = typeof profile.$inferSelect;

/** The outfits chosen for a day, so that they stay put while the day does. */
export const pick = pgTable("pick", {
  userId: userId(),
  day: date().notNull(),
  /** What they were chosen for. When this changes, they are chosen again. */
  situation: text().notNull(),
  outfits: jsonb().$type<{ ids: string[]; why: string }[]>().notNull(),
}, (t) => [primaryKey({ columns: [t.userId, t.day] })]);

/** Pictures of outfits being worn. Each combination is paid for once, then reused. */
export const look = pgTable("look", {
  userId: userId(),
  /** Which clothes it shows, and how they looked at the time (`lib/look.ts`). */
  key: text().notNull(),
  /** A small JPEG in base64. Null while it is being made, or if that failed. */
  image: text(),
  triedAt: timestamp("tried_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [primaryKey({ columns: [t.userId, t.key] })]);
