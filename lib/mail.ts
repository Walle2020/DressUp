/** Shared by the server and the browser. */
export type ImportResult = { error: string; reconnect?: boolean } | { found: number; returned: number; checked: number; failed: number; next?: string };

/** How long to leave Gmail alone after a check. */
export const CHECK_EVERY_MS = 6 * 3600_000;
export const isDue = (p: { mailAuto: boolean; mailCheckedAt: Date | null }, now = Date.now()) =>
  p.mailAuto && (!p.mailCheckedAt || now - p.mailCheckedAt.getTime() > CHECK_EVERY_MS);

/** The first check goes back three years. Later ones overlap by two days, since mail can arrive late or mid-check. */
export const mailSince = (through: Date | null) =>
  through ? `after:${Math.floor(through.getTime() / 1000) - 2 * 86400}` : "newer_than:3y";
