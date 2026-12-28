import { GmailScan, GoogleButton, PhotoImport, ReceiptImport } from "@/components/client";
import { GarmentFields } from "@/components/garment-fields";
import { requireUser } from "@/lib/auth";
import { canUseAi, googleConfigured } from "@/lib/env";
import { googleConnected } from "@/lib/google";

export default async function Add() {
  const user = await requireUser();
  const ai = canUseAi(user);
  const connected = googleConfigured && !user.isAnonymous && (await googleConnected());
  return (
    <>
      <h1>Add clothes</h1>
      {!ai && <p className="note">Reading receipts and photos is not switched on for this account. Adding by hand works.</p>}
      <section className="section">
        <h2>From Gmail</h2>
        <p>DressUp looks for order confirmations from the last three years and lists the clothes in them. It cannot send, change or delete mail, and it keeps the clothing details, not the emails.</p>
        {!googleConfigured ? <p className="note">Google is not set up on this site yet. The README has the steps.</p>
          : user.isAnonymous ? <GoogleButton mode="sign-in">Sign in with Google</GoogleButton>
          : !connected ? <GoogleButton mode="connect">Connect Gmail and Calendar</GoogleButton>
          : ai && <GmailScan />}
      </section>
      <section className="section"><h2>From a photo</h2><PhotoImport disabled={!ai} /></section>
      <section className="section"><h2>From a pasted receipt</h2><ReceiptImport disabled={!ai} /></section>
      <section className="section"><h2>By hand</h2><GarmentFields /></section>
    </>
  );
}
