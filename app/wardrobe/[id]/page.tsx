import { notFound } from "next/navigation";
import { removeGarment, showDrawing } from "../../actions";
import { ActionButton } from "@/components/client";
import { GarmentArt } from "@/components/garment-art";
import { GarmentFields } from "@/components/garment-fields";
import { requireUser } from "@/lib/auth";
import { getGarments, getProfile, getWears } from "@/lib/data";
import { Hue } from "@/components/hue";
import { today } from "@/lib/dates";
import { aboutPiece } from "@/lib/stylist/remarks";

export default async function Edit({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  const [garments, diary, { timezone }] = await Promise.all([getGarments(user.id), getWears(user.id, "2000-01-01"), getProfile(user.id)]);
  const garment = garments.find((g) => g.id === id);
  if (!garment) notFound();
  const times = diary.filter((w) => w.garmentIds.includes(id)).length;
  return (
    <div className="edit wide page">
      <div className="portrait"><GarmentArt {...garment} /></div>
      <div>
        <h1>{garment.name}</h1>
        <p className="soft">
          {times ? `Worn ${times} ${times === 1 ? "time" : "times"} since you started using DressUp.` : "Not worn yet since you started using DressUp."}
          {garment.seen > 0 && ` Spotted in ${garment.seen} of your photos.`}
        </p>
        <Hue lines={aboutPiece(garment, garments.filter((g) => g.status === "owned"), diary, today(timezone))} />
        <GarmentFields garment={garment} />
        {garment.imageUrl?.startsWith("/api/picture/") && (
          <details className="source">
            <summary>See the photo it came from</summary>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={garment.imageUrl} alt={`Where ${garment.name} was spotted`} loading="lazy" />
          </details>
        )}
        {garment.picture && !garment.cutout && <p className="small">When there is no photo to show, DressUp uses a picture made by AI. Details can differ.</p>}
        {(garment.cutout || garment.picture) && <ActionButton className="link" action={showDrawing.bind(null, garment.id)}>Show a drawing instead</ActionButton>}
        <p><ActionButton className="button quiet" action={removeGarment.bind(null, id)} confirm={`Remove ${garment.name} from your wardrobe?`}>Remove from wardrobe</ActionButton></p>
      </div>
    </div>
  );
}
