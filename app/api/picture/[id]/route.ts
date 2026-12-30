import { and, eq, like } from "drizzle-orm";
import sharp from "sharp";
import { currentUser } from "@/lib/auth";
import { getDb, schema } from "@/lib/db";
import { canPicture } from "@/lib/env";
import { pictureGarment, type StudioResult } from "@/lib/studio";

const { garment } = schema;

/** Making a picture takes a while. */
export const maxDuration = 60;

/** Makes the realistic picture of a garment. */
export async function POST(_: Request, { params }: RouteContext<"/api/picture/[id]">) {
  const user = await currentUser();
  if (!user || !canPicture(user)) return Response.json({ error: "Sign in to have pictures made.", stop: true } satisfies StudioResult, { status: 403 });
  return Response.json(await pictureGarment(user.id, (await params).id));
}

/** Serves a garment's own photo, the garment cut out of it, or the picture made of it, to its owner and to nobody else. */
export async function GET(request: Request, { params }: RouteContext<"/api/picture/[id]">) {
  const user = await currentUser();
  if (!user) return new Response(null, { status: 401 });
  const { id } = await params;
  const query = new URL(request.url).searchParams;
  const wanted = query.has("made") ? garment.picture : query.has("cut") ? garment.cutout : garment.imageUrl;
  const [row] = await (await getDb()).select({ image: wanted }).from(garment).where(and(eq(garment.id, id), eq(garment.userId, user.id)));
  const [, type, data] = row?.image?.match(/^data:(image\/(?:jpeg|webp));base64,(.+)$/) ?? [];
  if (!data) return new Response(null, { status: 404 });
  return new Response(Buffer.from(data, "base64"), {
    headers: { "Content-Type": type, "Cache-Control": "private, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff" },
  });
}

/** Keeps the cut-out the owner's browser made. An empty body means it did not come out well, so it is not tried again. */
export async function PUT(request: Request, { params }: RouteContext<"/api/picture/[id]">) {
  const user = await currentUser();
  if (!user) return new Response(null, { status: 401 });
  if (Number(request.headers.get("content-length")) > 2_000_000) return new Response(null, { status: 413 });
  const sent = Buffer.from(await request.arrayBuffer());
  if (sent.length > 2_000_000) return new Response(null, { status: 413 });
  let cutout = "";
  if (sent.length) {
    // Redrawn here, so only a small, real picture is ever stored.
    const webp = await sharp(sent, { limitInputPixels: 2_000_000 }).resize(480, 480, { fit: "inside", withoutEnlargement: true }).webp({ quality: 82 }).toBuffer().catch(() => null);
    if (!webp) return new Response(null, { status: 400 });
    cutout = `data:image/webp;base64,${webp.toString("base64")}`;
  }
  const { id } = await params;
  await (await getDb()).update(garment).set({ cutout }).where(and(eq(garment.id, id), eq(garment.userId, user.id), like(garment.imageUrl, "data:%")));
  return new Response(null, { status: 204 });
}
