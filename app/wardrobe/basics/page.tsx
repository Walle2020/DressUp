import { addBasics } from "../../actions";
import { PickForm } from "@/components/client";
import { GarmentArt } from "@/components/garment-art";
import { Hue } from "@/components/hue";
import { requireUser } from "@/lib/auth";
import { basicsFor } from "@/lib/basics";
import { getGarments, getProfile } from "@/lib/data";

export default async function Basics() {
  const user = await requireUser();
  const [profile, garments] = await Promise.all([getProfile(user.id), getGarments(user.id)]);
  const owned = new Set(garments.filter((g) => g.source !== "sample").map((g) => g.name));
  return (
    <div className="wide page">
      <div className="meet">
        <div>
          <h1>Tick what you own</h1>
          <p className="soft">You can rename or adjust anything later.</p>
        </div>
        <Hue lines={[
          { says: "Close enough is fine. I'm not fussy about shades. Well, a little.", sky: "mild" },
          { says: "Don't forget shoes. Every outfit needs a pair.", tint: "#74503a" },
        ]} />
      </div>
      <PickForm action={addBasics} field="basic" kind="basics">
        {basicsFor(profile.shopFor).map(([group, items]) => (
          <section key={group} className="section">
            <h2>{group}</h2>
            <ul className="grid">
              {items.map((b) => (
                <li key={b.name}>
                  <label className="tile pick">
                    <input type="checkbox" name="basic" value={b.name} disabled={owned.has(b.name)} />
                    <span className="art"><GarmentArt name={b.name} kind={b.kind} color={b.color} decorative /></span>
                    <strong>{b.name}</strong>
                    {owned.has(b.name) && <small>Already in your wardrobe</small>}
                  </label>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </PickForm>
    </div>
  );
}
