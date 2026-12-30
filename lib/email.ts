import { convert } from "html-to-text";

export interface MailPart {
  mimeType?: string;
  body?: { data?: string };
  parts?: MailPart[];
}

const decode = (data: string) => Buffer.from(data, "base64url").toString("utf8");

function findBody(part: MailPart, mimeType: string): string | null {
  if (part.mimeType === mimeType && part.body?.data) return decode(part.body.data);
  for (const child of part.parts ?? []) {
    const found = findBody(child, mimeType);
    if (found) return found;
  }
  return null;
}

/** Turns a receipt into compact text. Product image addresses are kept, since they identify the item. */
export function htmlToReceiptText(html: string): string {
  return convert(html, {
    wordwrap: false,
    // Email is untrusted: cap its size and nesting so a hostile message cannot tie up the server.
    limits: { maxInputLength: 300_000, maxDepth: 200 },
    selectors: [
      { selector: "a", options: { ignoreHref: true } },
      { selector: "img", options: { linkBrackets: ["[image ", "]"] } },
    ],
  });
}

const MAX_CHARS = 16_000;

export function receiptText(payload: MailPart): string {
  return bodyText(findBody(payload, "text/html"), findBody(payload, "text/plain"));
}

/** Shops put the detail in the HTML version, when there is one. */
export function bodyText(html: string | null, plain: string | null): string {
  const text = html ? htmlToReceiptText(html) : (plain ?? "");
  return text.replace(/\n{3,}/g, "\n\n").slice(0, MAX_CHARS);
}

/** Accepts an image address only if it really appeared in the email, over HTTPS. */
export function trustedImage(url: string | null, source: string): string | null {
  if (!url || !source.includes(url)) return null;
  try {
    return new URL(url).protocol === "https:" ? url : null;
  } catch {
    return null;
  }
}

/** The day an email was sent. Mail copied in from another account can arrive years later, so its own date wins, unless it is missing or in the future. */
export function sentOn(header: string | null | undefined, received: number): string {
  const sent = Date.parse(header ?? "");
  return new Date(sent > 0 && sent < received ? sent : received).toISOString().slice(0, 10);
}
