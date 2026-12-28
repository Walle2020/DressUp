import type { Metadata, Viewport } from "next";
import { Schibsted_Grotesk } from "next/font/google";
import Link from "next/link";
import type { ReactNode } from "react";
import { Analytics } from "@vercel/analytics/next";
import { currentUser } from "@/lib/auth";
import "./globals.css";

const font = Schibsted_Grotesk({ subsets: ["latin"], variable: "--font" });

export const metadata: Metadata = { title: "DressUp", description: "What to wear today, from the clothes you own." };
export const viewport: Viewport = { themeColor: "#dce6e3" };
export const dynamic = "force-dynamic";

export default async function Layout({ children }: { children: ReactNode }) {
  const user = await currentUser();
  return (
    <html lang="en" className={font.variable}>
      <body>
        <header className="top">
          <Link href="/" className="brand">DressUp</Link>
          {user && (
            <nav aria-label="Main">
              <Link href="/">Outfits</Link>
              <Link href="/wardrobe">Wardrobe</Link>
              <Link href="/gaps">Gaps</Link>
              <Link href="/settings">Settings</Link>
            </nav>
          )}
        </header>
        <main>{children}</main>
        <Analytics />
      </body>
    </html>
  );
}
