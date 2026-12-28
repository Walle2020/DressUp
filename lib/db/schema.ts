import { boolean, date, index, integer, jsonb, pgTable, primaryKey, real, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import type { Color, Kind } from "../wardrobe";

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

// DressUp tables.
export const profile = pgTable("profile", {
  userId: userId().primaryKey(),
  city: text(),
  latitude: real(),
  longitude: real(),
  timezone: text().notNull().default("UTC"),
  units: text().$type<"C" | "F">().notNull().default("F"),
  workFormality: integer("work_formality").notNull().default(3),
  shopFor: text("shop_for").$type<"men" | "women" | "all">().notNull().default("all"),
});

export const garment = pgTable("garment", {
  id: text().primaryKey(),
  userId: userId(),
  name: text().notNull(),
  brand: text(),
  kind: text().$type<Kind>().notNull(),
  color: text().$type<Color>().notNull(),
  warmth: real().notNull(),
  formality: real().notNull(),
  waterproof: boolean().notNull().default(false),
  imageUrl: text("image_url"),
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
  createdAt,
}, (t) => [index("garment_user_idx").on(t.userId, t.status)]);

export const wear = pgTable("wear", {
  userId: userId(),
  day: date().notNull(),
  garmentIds: jsonb("garment_ids").$type<string[]>().notNull(),
}, (t) => [uniqueIndex("wear_user_day_idx").on(t.userId, t.day)]);

export const importedEmail = pgTable("imported_email", {
  userId: userId(),
  messageId: text("message_id").notNull(),
  createdAt,
}, (t) => [primaryKey({ columns: [t.userId, t.messageId] })]);

export type Garment = typeof garment.$inferSelect;
export type Profile = typeof profile.$inferSelect;
