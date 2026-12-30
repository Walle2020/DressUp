import { notFound } from "next/navigation";
import { removeGarment, showDrawing } from "../../actions";
import { ActionButton } from "@/components/client";
import { GarmentArt } from "@/components/garment-art";
import { GarmentFields } from "@/components/garment-fields";
import { requireUser } from "@/lib/auth";
import { getGarments, getWears } from "@/lib/data";

export default async function Edit({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  const garment = (await getGarments(user.id)).find((g) => g.id === id);
  if (!garment) notFound();
  const times = (await getWears(user.id, "2000-01-01")).filter((w) => w.garmentIds.includes(id)).length;
  return (
    <div className="edit wide page">
      <div className="portrait"><GarmentArt {...garment} /></div>
      <div>
        <h1>{garment.name}</h1>
        <p className="soft">
          {times ? `Worn ${times} ${times === 1 ? "time" : "times"} since you started using DressUp.` : "Not worn yet since you started using DressUp."}
          {garment.seen > 0 && ` Spotted in ${garment.seen} of your photos.`}
        </p>
        <GarmentFields garment={garment} />
        {garment.imageUrl?.startsWith("/api/picture/") && (
          <details className="source">
            <summary>See the photo it came from</summary>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={garment.imageUrl} alt={`Where ${garment.name} was spotted`} loading="lazy" />
          </details>
        )}
        {garment.cutout && <ActionButton className="link" action={showDrawing.bind(null, garment.id)}>Show a drawing instead</ActionButton>}
        <p><ActionButton className="button quiet" action={removeGarment.bind(null, id)} confirm={`Remove ${garment.name} from your wardrobe?`}>Remove from wardrobe</ActionButton></p>
      </div>
    </div>
  );
}
