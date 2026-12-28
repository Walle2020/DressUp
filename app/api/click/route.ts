import { randomUUID } from "node:crypto";
import { currentUser } from "@/lib/auth";
import { getDb, schema } from "@/lib/db";
import { isKind } from "@/lib/wardrobe";

export async function POST(request: Request) {
  const user = await currentUser();
  const click = await request.json().catch(() => null);
  if (!user || !isKind(click?.kind) || typeof click.shop !== "string") return new Response(null, { status: 400 });
  await (await getDb()).insert(schema.shopClick).values({ id: randomUUID(), userId: user.id, kind: click.kind, shop: click.shop.slice(0, 100), promoted: click.promoted === true });
  return new Response(null, { status: 204 });
}
