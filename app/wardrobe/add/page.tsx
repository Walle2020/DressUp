import Link from "next/link";
import { GoogleButton, PhotoImport, ReceiptImport } from "@/components/client";
import { CheckMail } from "@/components/mail";
import { GarmentFields } from "@/components/garment-fields";
import { requireUser } from "@/lib/auth";
import { getProfile } from "@/lib/data";
import { canUseAi, googleConfigured } from "@/lib/env";
import { googleConnected } from "@/lib/google";

export default async function Add() {
  const user = await requireUser();
  const ai = canUseAi(user);
  const connected = googleConfigured && !user.isAnonymous && (await googleConnected());
  const { mailAuto, mailCheckedAt, timezone } = await getProfile(user.id);
  const checked = mailCheckedAt && new Intl.DateTimeFormat("en", { timeZone: timezone, dateStyle: "medium", timeStyle: "short" }).format(mailCheckedAt);
  return (
    <div className="wide page">
      <h1>Add your clothes</h1>
      <p className="soft">Start with any of these. Each one fills in what the others miss.</p>
      {!ai && <div className="banner"><p>Reading photos and receipts is not switched on for this account. Ticking basics and adding by hand both work.</p></div>}
      <div className="ways section">
        <section className="way first">
          <h2>Photos of you</h2>
          <p>Choose up to 60 at once: mirror photos, holidays, nights out. DressUp picks out the clothes and matches repeats. On an iPhone, search your library for your own name first.</p>
          <p className="small">Clothes on a rail or bed work too, and so do screenshots of orders. The photos are sent to an AI service to be read. DressUp keeps only a small crop of each garment.</p>
          <PhotoImport disabled={!ai} />
        </section>
        <section className="way">
          <h2>Order emails</h2>
          <p>Once Gmail is connected, DressUp reads three years of order and return emails by itself, then looks for new ones when you visit. An AI service reads them. DressUp can&apos;t send, change or delete mail, and keeps the clothing details, not the emails.</p>
          {!googleConfigured ? <p className="soft">Google is not set up on this site yet.</p>
            : user.isAnonymous ? <GoogleButton mode="sign-in">Sign in with Google</GoogleButton>
            : !connected ? <GoogleButton mode="connect">Connect Gmail and Calendar</GoogleButton>
            : <><p>Connected.{!mailAuto && " Automatic checks are off. You can turn them on under You."}{checked && ` Last checked ${checked}.`}</p><div><CheckMail disabled={!ai} /></div></>}
        </section>
        <section className="way">
          <h2>Everyday basics</h2>
          <p>Tick the shoes, jeans and T-shirts you own from a page of pictures. It takes about a minute, and shoes are what the other ways miss most.</p>
          <div><Link className="button" href="/wardrobe/basics">Tick your basics</Link></div>
        </section>
      </div>
      <div className="narrow" style={{ marginInline: 0, width: "min(100%, 40rem)" }}>
        <section className="section"><h2>Paste a receipt</h2><ReceiptImport disabled={!ai} /></section>
        <section className="section"><h2>Add one item by hand</h2><GarmentFields /></section>
      </div>
    </div>
  );
}
