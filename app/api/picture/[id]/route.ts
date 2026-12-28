import { and, eq } from "drizzle-orm";
import { currentUser } from "@/lib/auth";
import { getDb, schema } from "@/lib/db";

const { garment } = schema;

/** Serves a garment's own photo to its owner, and to nobody else. */
export async function GET(_: Request, { params }: RouteContext<"/api/picture/[id]">) {
  const user = await currentUser();
  if (!user) return new Response(null, { status: 401 });
  const { id } = await params;
  const [row] = await (await getDb()).select({ image: garment.imageUrl }).from(garment).where(and(eq(garment.id, id), eq(garment.userId, user.id)));
  const data = row?.image?.match(/^data:image\/jpeg;base64,(.+)$/)?.[1];
  if (!data) return new Response(null, { status: 404 });
  return new Response(Buffer.from(data, "base64"), {
    headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff" },
  });
}
