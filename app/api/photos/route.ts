import { randomUUID } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import { currentUser } from "@/lib/auth";
import { getGarments } from "@/lib/data";
import { getDb, schema } from "@/lib/db";
import { canUseAi } from "@/lib/env";
import { extractFromPhotos } from "@/lib/extract";
import { BATCH, type PhotoResult, type Picture } from "@/lib/photos";

const { garment } = schema;
const reply = (body: PhotoResult, status = 200) => Response.json(body, { status });

/** Reads one small batch of photos. The photos themselves are never stored. */
export async function POST(request: Request) {
  const user = await currentUser();
  if (!user) return reply({ error: "You are signed out. Sign in and choose the photos again." }, 401);
  if (!canUseAi(user)) return reply({ error: "Reading photos is not switched on for this account." }, 403);

  const files = (await request.formData()).getAll("photo").filter((f) => f instanceof File);
  const photos = await Promise.all(files.map(async (f) => new Uint8Array(await f.arrayBuffer())));
  const jpeg = (p: Uint8Array) => p[0] === 0xff && p[1] === 0xd8 && p.length < 1_500_000;
  if (!photos.length || photos.length > BATCH || !photos.every(jpeg)) return reply({ error: "Those photos could not be read." }, 400);

  try {
    // Sample clothes are nobody's, so a real photo must not be matched to one.
    const wardrobe = (await getGarments(user.id)).filter((g) => g.source !== "sample");
    const { items, groups } = await extractFromPhotos(photos, wardrobe);
    const db = await getDb();
    const pictures: Picture[] = [];
    let found = 0;
    let seenAgain = 0;
    await db.transaction(async (tx) => {
      for (const { sameAs, photo, box, timesSeen, ...item } of items) {
        // The reader is told to link repeats itself. This catches the plain ones it misses.
        const match = wardrobe.find((g) => g.id === sameAs)
          ?? wardrobe.find((g) => g.source === "photo" && g.kind === item.kind && g.color === item.color && g.name.toLowerCase() === item.name.toLowerCase());
        if (match) {
          seenAgain++;
          await tx.update(garment).set({ seen: sql`${garment.seen} + ${timesSeen}` }).where(and(eq(garment.id, match.id), eq(garment.userId, user.id)));
          if (!match.imageUrl) pictures.push({ id: match.id, photo: photo - 1, box });
          continue;
        }
        const { name, brand, kind, color, pattern, warmth, formality, waterproof } = item;
        const id = randomUUID();
        const [row] = await tx.insert(garment).values({
          id, userId: user.id, name, brand, kind, color, pattern, warmth, formality, waterproof, seen: timesSeen, source: "photo", status: "review",
        }).returning();
        wardrobe.push(row);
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
