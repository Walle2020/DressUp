import { setMailAuto } from "../actions";
import { ActionButton, GoogleButton, SettingsForm, SignOut } from "@/components/client";
import { ProfileFields } from "@/components/profile-fields";
import { requireUser } from "@/lib/auth";
import { getProfile } from "@/lib/data";
import { googleConfigured } from "@/lib/env";
import { googleConnected } from "@/lib/google";

export default async function You() {
  const user = await requireUser();
  const profile = await getProfile(user.id);
  const connected = googleConfigured && !user.isAnonymous && (await googleConnected());
  return (
    <div className="narrow page">
      <h1>About you</h1>
      <SettingsForm>
        <ProfileFields profile={profile} />
        <div><button className="button">Save</button></div>
      </SettingsForm>
      <section className="section">
        <h2>Account</h2>
        <p>{user.isAnonymous ? "You are using a guest account that lives in this browser. If you sign out, you can't get back to it." : `Signed in as ${user.email}. Gmail and Calendar are ${connected ? "connected" : "not connected"}.`}</p>
        <div className="row">
          {googleConfigured && (user.isAnonymous
            ? <GoogleButton mode="sign-in">Sign in with Google</GoogleButton>
            : <GoogleButton mode="connect">{connected ? "Reconnect Google" : "Connect Gmail and Calendar"}</GoogleButton>)}
          <SignOut />
        </div>
        {connected && (
          <p className="section">
            {profile.mailAuto ? "DressUp checks your Gmail for new order emails when you visit. " : "DressUp only checks your Gmail when you ask it to. "}
            <ActionButton className="link" action={setMailAuto.bind(null, !profile.mailAuto)}>{profile.mailAuto ? "Turn off automatic checks" : "Turn on automatic checks"}</ActionButton>
          </p>
        )}
      </section>
    </div>
  );
}
