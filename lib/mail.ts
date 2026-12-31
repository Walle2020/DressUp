/** Shared by the server and the browser. */
export type MailApp = "gmail" | "outlook";
/** `reconnect` names the mailbox that has to be connected again. */
export type ImportResult = { error: string; reconnect?: MailApp } | { found: number; returned: number; checked: number; failed: number; next?: string };

/** How long to leave a mailbox alone after a check. */
export const CHECK_EVERY_MS = 6 * 3600_000;
export const isDue = (p: { mailAuto: boolean; mailCheckedAt: Date | null }, now = Date.now()) =>
  p.mailAuto && (!p.mailCheckedAt || now - p.mailCheckedAt.getTime() > CHECK_EVERY_MS);

/** The first check goes back three years. Later ones overlap by two days, since mail can arrive late or mid-check. */
export const mailSince = (through: Date | null) =>
  through ? `after:${Math.floor(through.getTime() / 1000) - 2 * 86400}` : "newer_than:3y";
/** The same, for mailboxes that want a date. */
export const mailFrom = (through: Date | null, now = Date.now()) => new Date(through ? through.getTime() - 2 * 86400_000 : now - 3 * 365.25 * 86400_000);
