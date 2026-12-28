import Link from "next/link";
import { SettingsForm } from "@/components/client";
import { ProfileFields } from "@/components/profile-fields";
import { requireUser } from "@/lib/auth";
import { getProfile } from "@/lib/data";

export default async function Start() {
  const user = await requireUser();
  const profile = await getProfile(user.id);
  return (
    <div className="narrow page">
      <h1>First, a little about you</h1>
      <p className="soft">This shapes what DressUp suggests you wear and buy. Change it any time.</p>
      <SettingsForm>
        <input type="hidden" name="next" value="add" />
        <ProfileFields profile={profile} />
        <div className="row"><button className="button">Next, add your clothes</button><Link className="link" href="/wardrobe/add">Skip</Link></div>
      </SettingsForm>
    </div>
  );
}
