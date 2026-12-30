import type { Metadata, Viewport } from "next";
import { Instrument_Sans } from "next/font/google";
import Link from "next/link";
import type { ReactNode } from "react";
import { GarmentDefs } from "@/components/garment-art";
import { FigureTone } from "@/components/tone";
import { MailCheck } from "@/components/mail";
import { PhotoStrip } from "@/components/photos";
import { Nav } from "@/components/nav";
import { currentUser } from "@/lib/auth";
import { composioConfigured } from "@/lib/composio";
import { getProfile, hasClothes } from "@/lib/data";
import { canUseAi, googleConfigured } from "@/lib/env";
import { googleConnected } from "@/lib/google";
import { isDue } from "@/lib/mail";
import "./globals.css";

const font = Instrument_Sans({ subsets: ["latin"], variable: "--font", axes: ["wdth"] });

export const metadata: Metadata = { title: "DressUp", description: "What to wear today, from the clothes you own." };
export const viewport: Viewport = { themeColor: "#ffffff", viewportFit: "cover" };
export const dynamic = "force-dynamic";

/** Cheapest questions first: this runs on every page. */
async function mailDue(user: Awaited<ReturnType<typeof currentUser>>) {
  if (!user || user.isAnonymous || !googleConfigured || !canUseAi(user)) return false;
  return isDue(await getProfile(user.id)) && (await googleConnected("gmail"));
}

export default async function Layout({ children }: { children: ReactNode }) {
  const user = await currentUser();
  const [due, started] = await Promise.all([mailDue(user), user ? hasClothes(user.id) : false]);
  return (
    <html lang="en" className={font.variable}>
      <body>
        <GarmentDefs />
        <FigureTone />
        <header className="top">
          <div className="wide">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <Link href="/" className="brand"><img src="/icon.svg" alt="" width="30" height="30" />DressUp</Link>
            {user && <Nav started={started} />}
          </div>
        </header>
        {user && !user.isAnonymous && <MailCheck due={due} composio={composioConfigured()} />}
        {user && <PhotoStrip />}
        <main>{children}</main>
      </body>
    </html>
  );
}
