import "server-only";
import { cookies, headers } from "next/headers";
import { TURNS, turnCookie, type TurningPage } from "./turns";

/**
 * Which turn this visit to a page is. A refresh takes the next one. Anything the page asks for while
 * it is open stays on the same one, so nothing changes under someone who is looking at it.
 */
export async function turnOf(page: TurningPage): Promise<number> {
  const [jar, head] = await Promise.all([cookies(), headers()]);
  const saved = jar.get(turnCookie(page))?.value;
  if (!saved || !/^\d{1,6}$/.test(saved)) return Math.floor(Math.random() * 1000);
  // Only a browser loading a whole page asks for HTML.
  return (Number(saved) + (head.get("accept")?.includes("text/html") ? 1 : 0)) % TURNS;
}
