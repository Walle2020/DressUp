// Which emails are about clothes someone bought or sent back. Pure, so it can be tested.
// Gmail does this in its search (`lib/google.ts`). Other mailboxes cannot, so the same rules are applied here.

const any = (words: string) => new RegExp(`(?<![\\p{L}\\p{N}])(?:${words})(?![\\p{L}\\p{N}])`, "iu");

const PURCHASE = any("orders?|purchases?|receipts?");
const DONE = any("confirmation|confirmed|thanks|thank you|received|placed|receipts?|got your order");
/** Shipping notices repeat the order. */
const ON_ITS_WAY = any("shipped|shipping|delivered|delivery");
const BACK = any("returns?|returned|refunds?|refunded|exchanges?|exchanged|cancelled|canceled");
const GARMENTS = any("shirts?|tees?|t-shirts?|polos?|blouses?|sweaters?|cardigans?|hoodies?|jackets?|coats?|blazers?|suits?|pants?|jeans?|chinos?|trousers|leggings|shorts|skirts?|dress|dresses|sneakers?|shoes?|boots?");

/** What a mail server is asked for: parts of words, so it finds more than is wanted. `isOrder` then decides. */
export const SUBJECTS = ["order", "purchase", "receipt", "return", "refund", "exchange", "cancel"];
export const isOrder = (subject: string) => BACK.test(subject) || (PURCHASE.test(subject) && DONE.test(subject) && !ON_ITS_WAY.test(subject));
/** Keeps out food, travel and software before anything is sent to the AI. */
export const mentionsClothes = (text: string) => GARMENTS.test(text);

/** Folders with mail nobody received, or threw away. */
const SKIP = /^(deleted messages|deleted items|trash|bin|junk|spam|sent|sent messages|sent items|drafts|notes|outbox)$/i;
export const worthReading = (folder: { name: string; specialUse?: string; flags: Set<string> }) =>
  !folder.flags.has("\\Noselect") && !folder.flags.has("\\NonExistent") && !["\\Trash", "\\Junk", "\\Sent", "\\Drafts"].includes(folder.specialUse ?? "") && !SKIP.test(folder.name);

const APPLE = ["icloud.com", "me.com", "mac.com"];
export const isAppleMail = (email: string) => APPLE.includes(email.split("@")[1]?.toLowerCase() ?? "");
/** Apple's servers usually want only the part before the @, and sometimes all of it. */
export const appleNames = (email: string) => (isAppleMail(email) ? [email.split("@")[0], email] : [email]);

/** App-specific passwords are 16 lower-case characters, shown in fours. An Apple Account password needs a capital, so it never passes. */
export const appPassword = (typed: string): string | null => {
  const plain = typed.replace(/[\s\-\u2010-\u2015]/g, "");
  return /^[a-z0-9]{16}$/.test(plain) ? plain.match(/.{4}/g)!.join("-") : null;
};

/** Points at one email in someone's own mailbox. */
export interface MailRef { key: string; folder: string; uid: number }
export const isMailRef = (v: unknown): v is MailRef => {
  const r = v as MailRef;
  return typeof r === "object" && r !== null && typeof r.key === "string" && /^icloud:[0-9a-f]{40}$/.test(r.key)
    && typeof r.folder === "string" && r.folder.length > 0 && r.folder.length < 500 && Number.isSafeInteger(r.uid) && r.uid > 0;
};
/** How many emails are read at a time. */
export const MAIL_BATCH = 10;
