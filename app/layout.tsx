import type { Metadata, Viewport } from "next";
import { Instrument_Sans } from "next/font/google";
import Link from "next/link";
import type { ReactNode } from "react";
import { GarmentDefs } from "@/components/garment-art";
import { Nav } from "@/components/nav";
import { currentUser } from "@/lib/auth";
import "./globals.css";

const font = Instrument_Sans({ subsets: ["latin"], variable: "--font" });

export const metadata: Metadata = { title: "DressUp", description: "What to wear today, from the clothes you own." };
export const viewport: Viewport = { themeColor: "#ffffff", viewportFit: "cover" };
export const dynamic = "force-dynamic";

export default async function Layout({ children }: { children: ReactNode }) {
  const user = await currentUser();
  return (
    <html lang="en" className={font.variable}>
      <body>
        <GarmentDefs />
        <header className="top">
          <div className="wide">
            <Link href="/" className="brand">DressUp</Link>
            {user && <Nav />}
          </div>
        </header>
        <main>{children}</main>
      </body>
    </html>
  );
}
