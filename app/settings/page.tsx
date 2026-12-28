import { GoogleButton, SettingsForm, SignOut } from "@/components/client";
import { requireUser } from "@/lib/auth";
import { getProfile } from "@/lib/data";
import { googleConfigured } from "@/lib/env";
import { googleConnected } from "@/lib/google";
import { FORMALITY_LABELS } from "@/lib/wardrobe";

export default async function Settings() {
  const user = await requireUser();
  const profile = await getProfile(user.id);
  const connected = googleConfigured && !user.isAnonymous && (await googleConnected());
  return (
    <>
      <h1>Settings</h1>
      <SettingsForm>
        <label className="field">City, for the forecast<input name="city" defaultValue={profile.city ?? ""} autoComplete="address-level2" /></label>
        <div className="fields">
          <label className="field">How you dress for work
            <select name="workFormality" defaultValue={profile.workFormality}>
              {Object.entries(FORMALITY_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </label>
          <label className="field">Suggest clothes from
            <select name="shopFor" defaultValue={profile.shopFor}>
              <option value="all">All departments</option><option value="men">Men&apos;s</option><option value="women">Women&apos;s</option>
            </select>
          </label>
          <label className="field">Temperature
            <select name="units" defaultValue={profile.units}><option value="F">Fahrenheit</option><option value="C">Celsius</option></select>
          </label>
        </div>
        <div><button className="button">Save settings</button></div>
      </SettingsForm>
      <section className="section">
        <h2>Account</h2>
        <p>{user.isAnonymous ? "You are using the sample. Signing out deletes your way back to it." : `Signed in as ${user.email}. Gmail and Calendar are ${connected ? "connected" : "not connected"}.`}</p>
        <div className="row">
          {googleConfigured && (user.isAnonymous
            ? <GoogleButton mode="sign-in">Sign in with Google</GoogleButton>
            : <GoogleButton mode="connect">{connected ? "Reconnect Google" : "Connect Gmail and Calendar"}</GoogleButton>)}
          <SignOut />
        </div>
      </section>
    </>
  );
}
