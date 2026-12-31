import Link from "next/link";
import { disconnectGoogle, setMailAuto } from "../actions";
import { ActionButton, DeleteAccount, GoogleButton, MicrosoftButton, SettingsForm, SignOut } from "@/components/client";
import { ProfileFields } from "@/components/profile-fields";
import { Hue } from "@/components/hue";
import { SignInWays } from "@/components/sign-in";
import { requireUser } from "@/lib/auth";
import { AccessNote, ConnectionResult } from "@/components/connection";
import { composioConfigured } from "@/lib/composio";
import { getGarments, getProfile } from "@/lib/data";
import { getToKnow } from "@/lib/profile-guess";
import { googleConfigured, mailer, microsoftConfigured } from "@/lib/env";
import { googleConnected } from "@/lib/google";
import { mailboxes } from "@/lib/mailboxes";

export default async function You({ searchParams }: { searchParams: Promise<{ google?: string | string[] }> }) {
  const { google } = await searchParams;
  const user = await requireUser();
  const [saved, garments] = await Promise.all([getProfile(user.id), getGarments(user.id)]);
  const profile = await getToKnow(user, saved, garments);
  const composio = composioConfigured();
  const signedIn = googleConfigured && !user.isAnonymous;
  const boxes = user.isAnonymous ? [] : await mailboxes(user.id);
  const connected = boxes.includes("gmail");
  const outlook = boxes.includes("outlook");
  const calendar = signedIn && (await googleConnected("googlecalendar"));
  return (
    <div className="narrow page">
      <div className="meet">
        <h1>About you</h1>
        <Hue lines={[
          Object.keys(profile.guessed).length ? { says: "I guessed some of this from your clothes. Tell me where I'm wrong.", sky: "mild" } : { says: "The better I know you, the better I dress you.", sky: "mild" },
          { says: "Do you feel the cold? I do. Tell me below and I'll add a layer.", sky: "freezing", wears: ["hat"] },
          { says: "No wrong answers. They only change what I suggest.", sky: "warm" },
        ]} />
      </div>
      <ConnectionResult outcome={google} />
      <SettingsForm>
        <ProfileFields profile={profile} />
        <div><button className="button">Save</button></div>
      </SettingsForm>
      <section className="section">
        <h2>Account</h2>
        <p>{user.isAnonymous ? "You are using a guest account that lives in this browser. If you sign out, you can't get back to it." : `Signed in as ${user.email}.${composio ? "" : `${outlook ? " Hotmail or Outlook is connected." : ""} Gmail is ${connected ? "connected" : "not connected"}. Calendar is ${calendar ? "connected" : "not connected, so meetings are not counted"}.`}`}</p>
        <div className="row">
          {user.isAnonymous && <SignInWays google={googleConfigured} microsoft={microsoftConfigured} composio={composio} email={mailer.ready} ask="Sign in with" />}
          {signedIn && (!composio && <>{!connected && <GoogleButton mode="connect" composio={false}>Connect Gmail</GoogleButton>}{!calendar && <GoogleButton mode="connect" composio={false} app="googlecalendar">Connect Calendar</GoogleButton>}</>)}
          {microsoftConfigured && !user.isAnonymous && !outlook && <MicrosoftButton mode="connect" quiet={connected}>Connect Hotmail or Outlook</MicrosoftButton>}
          <SignOut />
        </div>
        {composio && signedIn && ([["gmail", "Gmail", connected], ["googlecalendar", "Calendar", calendar]] as const).map(([app, name, on]) => (
          <div key={app} className="section">
            <h3>{name}</h3>
            {on
              ? <div className="row"><GoogleButton mode="connect" composio app={app}>Reconnect {name}</GoogleButton><ActionButton className="link" action={disconnectGoogle.bind(null, app)} confirm={`Disconnect ${name}? Your wardrobe stays as it is.`}>Disconnect</ActionButton></div>
              : <><GoogleButton mode="connect" composio app={app}>Connect {name}</GoogleButton><AccessNote app={name} /></>}
          </div>
        ))}
        {boxes.length > 0 && (
          <p className="section">
            {profile.mailAuto ? "DressUp checks your email for new orders when you visit. " : "DressUp only checks your email when you ask it to. "}
            <ActionButton className="link" action={setMailAuto.bind(null, !profile.mailAuto)}>{profile.mailAuto ? "Turn off automatic checks" : "Turn on automatic checks"}</ActionButton>
          </p>
        )}
        <div className="section row"><Link className="link" href="/privacy">Privacy</Link><DeleteAccount /></div>
      </section>
    </div>
  );
}
