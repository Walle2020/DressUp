"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/today", label: "Today", icon: "M4 6h16v14H4z M4 10h16 M8 3v4 M16 3v4" },
  { href: "/wardrobe", label: "Wardrobe", icon: "M12 8a2 2 0 1 0-2-2 M12 8v2 M12 10 3 16.500v1.500h18v-1.500z" },
  { href: "/shop", label: "Shop", icon: "M5 8h14l1 12H4z M9 11V7a3 3 0 0 1 6 0v4" },
  { href: "/you", label: "You", icon: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M4.5 20c1-4 4-5.5 7.5-5.500s6.5 1.5 7.5 5.5" },
];

/** Only the account until there is a wardrobe, so that a new person has one thing to do.
 * Along the top on a computer, along the bottom within thumb's reach on a phone. */
export function Nav({ started }: { started: boolean }) {
  const path = usePathname();
  if (path === "/welcome") return null;
  return (
    <nav className={started ? "nav" : "nav alone"} aria-label="Main">
      {LINKS.filter((l) => started || l.href === "/you").map(({ href, label, icon }) => (
        <Link key={href} href={href} aria-current={path.startsWith(href) ? "page" : undefined}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d={icon} /></svg>
          {label}
        </Link>
      ))}
    </nav>
  );
}
