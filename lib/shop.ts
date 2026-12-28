import "server-only";
import type { Profile } from "./db/schema";
import { spendOf, type SpendKey } from "./person";
import type { Color, Kind } from "./wardrobe";

// Live products from Shopify's Global Catalog, which searches every Shopify shop. It needs no key.
// Its rules: show results to shoppers only, keep prices ten minutes at most, use links unchanged.
// https://shopify.dev/docs/agents/catalog
const ENDPOINT = "https://catalog.shopify.com/api/ucp/mcp";
const AGENT = "https://shopify.dev/ucp/agent-profiles/examples/2026-08-25/valid-with-capabilities.json";

/** Set once Shopify accepts the site into its commission programme. */
const CATALOG_ID = process.env.SHOPIFY_CATALOG_ID;
export const earnsCommission = Boolean(CATALOG_ID);

export interface Product {
  id: string;
  title: string;
  shop: string;
  url: string;
  image: string;
  price: string;
  was: string | null;
  rating: number;
  reviews: number;
  promoted: boolean;
}

interface Money { amount: number; currency: string }
interface Variant { id: string; url?: string; price?: Money; list_price?: Money; seller?: { name?: string }; placement?: object }
interface CatalogProduct {
  id: string;
  title: string;
  media?: { type: string; url: string }[];
  rating?: { value: number; count: number };
  variants?: Variant[];
}

const TIERS: Record<SpendKey, string[]> = { value: ["low", "medium"], mid: ["medium"], premium: ["high"] };
const CURRENCY: Record<string, string> = {
  US: "USD", GB: "GBP", CA: "CAD", AU: "AUD", NZ: "NZD", IN: "INR", JP: "JPY", SG: "SGD", CH: "CHF", SE: "SEK", DK: "DKK", NO: "NOK", AE: "AED",
  ...Object.fromEntries(["DE", "FR", "IT", "ES", "NL", "BE", "IE", "AT", "PT", "FI", "GR", "LU"].map((c) => [c, "EUR"])),
};

const money = ({ amount, currency }: Money) => {
  const format = new Intl.NumberFormat("en", { style: "currency", currency, currencyDisplay: "narrowSymbol" });
  const digits = format.resolvedOptions().maximumFractionDigits ?? 2;
  const value = amount / 10 ** digits;
  return new Intl.NumberFormat("en", { style: "currency", currency, currencyDisplay: "narrowSymbol", minimumFractionDigits: Number.isInteger(value) ? 0 : digits }).format(value);
};

/** Shopify can shrink its own images, and asks that they are not copied elsewhere. */
function picture(url: string) {
  const u = new URL(url);
  if (u.hostname === "cdn.shopify.com") u.searchParams.set("width", "480");
  return u.href;
}

let token: { value: string; until: number } | undefined;
async function accessToken(): Promise<string | null> {
  const { SHOPIFY_CLIENT_ID: client_id, SHOPIFY_CLIENT_SECRET: client_secret } = process.env;
  if (!client_id || !client_secret) return null;
  if (token && token.until > Date.now()) return token.value;
  const res = await fetch("https://api.shopify.com/auth/access_token", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ client_id, client_secret, grant_type: "client_credentials" }),
    signal: AbortSignal.timeout(5000),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Shopify sign-in returned ${res.status}`);
  const { access_token } = (await res.json()) as { access_token: string };
  token = { value: access_token, until: Date.now() + 5 * 60_000 };
  return access_token;
}

async function search(catalog: Record<string, unknown>): Promise<CatalogProduct[]> {
  const auth = await accessToken();
  const res = await fetch(ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json, text/event-stream", ...(auth && { Authorization: `Bearer ${auth}` }) },
    body: JSON.stringify({
      jsonrpc: "2.0", id: 1, method: "tools/call",
      params: { name: "search_catalog", arguments: { meta: { "ucp-agent": { profile: AGENT } }, catalog: { ...catalog, ...(CATALOG_ID && { catalog_id: CATALOG_ID }) } } },
    }),
    signal: AbortSignal.timeout(6000),
    // Commission links identify one visit each, so those answers are never shared.
    ...(CATALOG_ID ? { cache: "no-store" } : { cache: "force-cache", next: { revalidate: 600 } }),
  });
  if (!res.ok) throw new Error(`Product search returned ${res.status}`);
  const body = (await res.json()) as { result?: { structuredContent?: { products?: CatalogProduct[] } } };
  const products = body.result?.structuredContent?.products;
  if (!products) throw new Error("Product search sent no products");
  return products;
}

const CHILD = /\b(kids?|boys?|girls?|toddlers?|bab(?:y|ies)|infants?|youth|child(?:ren)?|juniors?)\b/i;

/** Price limits are offered only where 50, 100 and 200 are sensible amounts. */
export const priceLimits = (country: string | null) => (["USD", "GBP", "EUR", "CAD", "AUD"].includes(CURRENCY[country ?? "US"]) ? [50, 100, 200].map((max) => ({ max, label: `Under ${money({ amount: max * 100, currency: CURRENCY[country ?? "US"] })}` })) : []);

const UNWANTED = /\b(motorcycle|costume|cosplay|scrubs?|hi-vis|dog|pet)\b/i;

/** Words that show a product really is the garment asked for. Search alone puts rain boots among raincoats. */
const IS_A: Partial<Record<Kind, RegExp>> = {
  tshirt: /t-?shirt|\btee\b/i,
  polo: /polo/i,
  shirt: /(?<!t-?|sweat)shirt|oxford|button[- ](?:down|up)/i,
  blouse: /blouse|shirt|\btop\b/i,
  sweater: /sweater|jumper|pullover|knit|crew ?neck|cashmere|merino/i,
  hoodie: /hood|sweatshirt/i,
  blazer: /blazer|sport ?coat|suit jacket/i,
  jacket: /jacket|overshirt|shacket|\bcpo\b/i,
  coat: /coat|parka/i,
  raincoat: /rain ?(?:jacket|coat|shell|parka)|waterproof.*(?:jacket|coat|shell)|(?:jacket|coat|shell).*waterproof|trench|torrentshell/i,
  jeans: /jean|denim/i,
  trousers: /trouser|\bpants?\b|chino|slacks/i,
  shorts: /shorts?\b(?!.sleeve)/i,
  skirt: /skirt/i,
  dress: /dress\b/i,
  sneakers: /sneaker|trainer|running shoe|runner/i,
  shoes: /loafer|derby|brogue|moccasin|oxford|dress shoe|cap toe/i,
  boots: /boot/i,
};

/** What shops call our colours. Colours with no fair equivalent are left to the search words. */
const SHOP_COLORS: Partial<Record<Color, string[]>> = {
  black: ["Black"], white: ["White"], cream: ["Cream", "White", "Beige"], grey: ["Gray"], navy: ["Navy", "Blue"], denim: ["Blue", "Navy"],
  beige: ["Beige", "Brown"], brown: ["Brown"], "light blue": ["Blue"], blue: ["Blue"], green: ["Green"], olive: ["Green"], burgundy: ["Red", "Burgundy"],
};

/**
 * Tidies results: the right garment and currency, for adults, one per shop so the choice is real.
 * Only products that at least five buyers rate four or higher get through. Unknown shops selling a
 * famous brand far too cheaply are common, and an empty row is better than sending someone to one.
 */
export function pickProducts(found: CatalogProduct[], country: string, options: { kind: Kind; sale: boolean; limit: number }): Product[] {
  const shops = new Set<string>();
  const picked: Product[] = [];
  for (const p of found) {
    const v = p.variants?.[0];
    const image = p.media?.find((m) => m.type === "image")?.url;
    const shop = v?.seller?.name?.trim();
    if (!v?.url?.startsWith("https://") || !v.price || !shop || !image?.startsWith("https://")) continue;
    if (!p.rating || p.rating.value < 4 || p.rating.count < 5) continue;
    if (CHILD.test(p.title) || UNWANTED.test(p.title) || shops.has(shop) || IS_A[options.kind]?.test(p.title) === false) continue;
    if (CURRENCY[country] && v.price.currency !== CURRENCY[country]) continue;
    const reduced = v.list_price && v.list_price.currency === v.price.currency && v.list_price.amount > v.price.amount;
    if (options.sale && !reduced) continue;
    shops.add(shop);
    picked.push({
      id: v.id, title: p.title, shop, url: v.url, image: picture(image), price: money(v.price), was: reduced ? money(v.list_price!) : null,
      rating: p.rating.value, reviews: p.rating.count, promoted: Boolean(v.placement),
    });
    if (picked.length === options.limit) break;
  }
  return picked;
}

/** Returns null when the search is unavailable. Nothing about the person is sent beyond department, country and price range. */
export async function findProducts(want: { name: string; kind: Kind; color: Color }, profile: Profile, options: { max?: number; sale?: boolean } = {}): Promise<Product[] | null> {
  const country = profile.country ?? "US";
  const { shopFor } = profile;
  const filters = {
    available: true,
    condition: ["new"],
    ships_to: { country },
    ships_from: [{ country }],
    // A set limit already says what is affordable. A tier on top would hide bargains.
    ...(options.max ? { price: { max: options.max * 100 } } : { price_tier: TIERS[spendOf(profile)] }),
    rating: { variant: { min: 4, min_count: 5 } },
  };
  const gender = shopFor === "all" ? [] : [{ name: "Target gender", values: [shopFor === "men" ? "Male" : "Female", "Unisex"] }];
  const colors = SHOP_COLORS[want.color];
  const query = shopFor === "all" ? want.name : `${shopFor}'s ${want.name}`;
  const ask = async (attributes: object[]) => {
    const found = await search({ query, view: "compact", filters: { ...filters, ...(attributes.length && { attributes }) }, context: { address_country: country }, pagination: { limit: 40 } });
    return pickProducts(found, country, { kind: want.kind, sale: options.sale ?? false, limit: 4 });
  };
  try {
    const exact = await ask([...gender, ...(colors ? [{ name: "Color", values: colors }] : [])]);
    // Some shops don't say what colour things are, so a thin row is worth a second look without it.
    if (exact.length >= 2 || !colors) return exact;
    const wider = await ask(gender);
    return [...exact, ...wider.filter((w) => !exact.some((e) => e.shop === w.shop))].slice(0, 4);
  } catch (error) {
    console.error("Product search failed", error);
    return null;
  }
}
