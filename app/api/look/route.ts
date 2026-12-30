import { and, eq } from "drizzle-orm";
import { currentUser } from "@/lib/auth";
import { getProfile } from "@/lib/data";
import { getDb, schema } from "@/lib/db";
import { canUseAi, picturesOn } from "@/lib/env";
import { pictureOutfit, type LookResult } from "@/lib/look";

const { look } = schema;
export const maxDuration = 60;
const reply = (body: LookResult, status = 200) => Response.json(body, { status });

/** Makes a picture of an outfit, or returns the one already made. */
export async function POST(request: Request) {
  if (!picturesOn()) return reply({ error: "Realistic pictures are switched off." }, 404);
  const user = await currentUser();
  if (!user || !canUseAi(user)) return reply({ error: "Sign in with Google to see realistic pictures." }, 403);
  const ids: unknown = await request.json().catch(() => null);
  if (!Array.isArray(ids) || !ids.length || ids.length > 8 || !ids.every((id) => typeof id === "string")) return reply({ error: "That outfit could not be read." }, 400);
  const { shopFor } = await getProfile(user.id);
  return reply(await pictureOutfit(user.id, shopFor, ids));
}

/** Serves a picture to its owner, and to nobody else. */
export async function GET(request: Request) {
  const user = await currentUser();
  if (!user) return new Response(null, { status: 401 });
  const key = new URL(request.url).searchParams.get("key") ?? "";
  const [row] = await (await getDb()).select({ image: look.image }).from(look).where(and(eq(look.userId, user.id), eq(look.key, key)));
  if (!row?.image) return new Response(null, { status: 404 });
  return new Response(Buffer.from(row.image, "base64"), {
    headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff" },
  });
}
