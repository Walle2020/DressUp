import { randomUUID } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import { currentUser } from "@/lib/auth";
import { getGarments, withoutPicture } from "@/lib/data";
import { getDb, schema } from "@/lib/db";
import { canUseAi } from "@/lib/env";
import { extractFromPhotos } from "@/lib/extract";
import { OVER, useQuota } from "@/lib/quota";
import { alreadyHave, BATCH, type PhotoResult, type Picture } from "@/lib/photos";

const { garment } = schema;
const reply = (body: PhotoResult, status = 200) => Response.json(body, { status });

/** Reads one small batch of photos. The photos themselves are never stored. */
export async function POST(request: Request) {
  const user = await currentUser();
  if (!user) return reply({ error: "You are signed out. Sign in and choose the photos again." }, 401);
  if (!canUseAi(user)) return reply({ error: "Sign in to read photos." }, 403);

  const form = await request.formData();
  const files = form.getAll("photo").filter((f) => f instanceof File);
  const photos = await Promise.all(files.map(async (f) => new Uint8Array(await f.arrayBuffer())));
  const jpeg = (p: Uint8Array) => p[0] === 0xff && p[1] === 0xd8 && p.length < 1_500_000;
  if (!photos.length || photos.length > BATCH || !photos.every(jpeg)) return reply({ error: "Those photos could not be read." }, 400);
  if (!(await useQuota(user.id, "photo", photos.length))) return reply({ error: OVER.photo }, 429);

  try {
    // Sample clothes are nobody's, so a real photo must not be matched to one.
    const real = async () => (await getGarments(user.id)).filter((g) => g.source !== "sample");
    const listed = await real();
    const { items, groups } = await extractFromPhotos(photos, listed, form.get("cutOut") === "1");
    const knew = new Set(listed.map((g) => g.id));
    const db = await getDb();
    const pictures: Picture[] = [];
    let found = 0;
    let seenAgain = 0;
    await db.transaction(async (tx) => {
      // Batches are read side by side but saved one at a time, so each sees what the last one added.
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`photos:${user.id}`}))`);
      const now = (await tx.select(withoutPicture).from(garment).where(eq(garment.userId, user.id))).filter((g) => g.source !== "sample" && g.status !== "returned");
      for (const { photo, box, timesSeen, ...item } of items) {
        const match = alreadyHave(item, now, knew);
        if (match) {
          seenAgain++;
          await tx.update(garment).set({ seen: sql`${garment.seen} + ${timesSeen}` }).where(and(eq(garment.id, match.id), eq(garment.userId, user.id)));
          if (!match.imageUrl) pictures.push({ id: match.id, photo: photo - 1, box });
          continue;
        }
        const { name, brand, kind, color, pattern, warmth, formality, waterproof, everyday, hex } = item;
        const id = randomUUID();
        const [row] = await tx.insert(garment).values({
          id, userId: user.id, name, brand, kind, color, pattern, warmth, formality, waterproof, everyday, hex, seen: timesSeen, source: "photo", status: "review",
        }).returning();
        now.push(row);
        // Two alike in one batch were told apart by the reader, so they must not be merged here.
        knew.add(id);
        pictures.push({ id, photo: photo - 1, box });
        found++;
      }
    });
    return reply({ found, seenAgain, groups, pictures });
  } catch (error) {
    console.error("Photos could not be read", error);
    return reply({ error: "These photos could not be read just now." }, 502);
  }
}

/** Stores the small crops the browser cut from its own copy of the photos. */
export async function PUT(request: Request) {
  const user = await currentUser();
  const pictures: unknown = await request.json().catch(() => null);
  if (!user || !Array.isArray(pictures)) return new Response(null, { status: 400 });
  const db = await getDb();
  for (const { id, image } of pictures.slice(0, 60)) {
    if (typeof image !== "string" || image.length > 160_000 || !/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(image)) continue;
    await db.update(garment).set({ imageUrl: image, cutout: null }).where(and(eq(garment.id, String(id)), eq(garment.userId, user.id)));
  }
  return new Response(null, { status: 204 });
}
