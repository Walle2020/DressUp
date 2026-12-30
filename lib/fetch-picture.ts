import "server-only";
import { lookup as resolve } from "node:dns";
import { get, type RequestOptions } from "node:https";
import { BlockList, isIP, type LookupFunction } from "node:net";
import sharp from "sharp";

// The addresses come from emails, so they must never lead to this server's own network.
const inside = new BlockList();
for (const [net, bits] of [["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.2.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["198.51.100.0", 24], ["203.0.113.0", 24], ["224.0.0.0", 3]] as const) inside.addSubnet(net, bits, "ipv4");
for (const [net, bits] of [["2001::", 23], ["2001:db8::", 32], ["2002::", 16]] as const) inside.addSubnet(net, bits, "ipv6");
const global6 = new BlockList();
global6.addSubnet("2000::", 3, "ipv6");

export const isPublic = (address: string) => {
  const family = isIP(address);
  return family === 4 ? !inside.check(address, "ipv4") : family === 6 && global6.check(address, "ipv6") && !inside.check(address, "ipv6");
};

/** Checks the address that is actually connected to, so a name cannot change its answer in between. */
const publicOnly: LookupFunction = (host, options, done) => {
  resolve(host, { ...options, all: true }, (error, found) => {
    const safe = (found ?? []).filter((a) => isPublic(a.address));
    if (error || !safe.length) return done(error ?? new Error("Not a public address"), "", 4);
    if (options.all) done(null, safe);
    else done(null, safe[0].address, safe[0].family);
  });
};

const LIMIT = 6_000_000;

function download(url: URL, signal: AbortSignal, options: RequestOptions, hops = 3): Promise<Buffer> {
  return new Promise((done, fail) => {
    // A numeric host skips the lookup, so it is refused here.
    if (url.protocol !== "https:" || (url.port && !options.port) || url.username || isIP(url.hostname.replace(/^\[|\]$/g, ""))) return fail(new Error("Not a picture address"));
    get(url, { lookup: publicOnly, headers: { accept: "image/*" }, signal, ...options }, (res) => {
      const next = res.headers.location;
      if (next && res.statusCode! >= 300 && res.statusCode! < 400) {
        res.destroy();
        return hops > 0 && URL.canParse(next, url) ? done(download(new URL(next, url), signal, options, hops - 1)) : fail(new Error("Too many redirects"));
      }
      if (res.statusCode !== 200) { res.destroy(); return fail(new Error(`Answered ${res.statusCode}`)); }
      const parts: Buffer[] = [];
      let size = 0;
      res.on("data", (part: Buffer) => {
        size += part.length;
        if (size > LIMIT) res.destroy(new Error("Too large"));
        else parts.push(part);
      }).on("end", () => done(Buffer.concat(parts))).on("error", fail);
    }).on("error", fail);
  });
}

/** A shop's product picture as a small JPEG, or null if it is gone, blank or not a picture. */
export async function fetchPicture(url: string, options: RequestOptions = {}): Promise<Uint8Array | null> {
  try {
    const image = sharp(await download(new URL(url), AbortSignal.timeout(6000), options), { limitInputPixels: 40_000_000 });
    const { width: w = 0, height: h = 0 } = await image.metadata();
    if (Math.min(w, h) < 40 || Math.max(w / h, h / w) > 3) return null;
    return new Uint8Array(await image.resize(640, 640, { fit: "inside", withoutEnlargement: true }).flatten({ background: "#fff" }).jpeg({ quality: 82 }).toBuffer());
  } catch {
    return null;
  }
}
