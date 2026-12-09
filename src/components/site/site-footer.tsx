import Link from "next/link";
import { Logo } from "@/components/brand/logo";

const COLS = [
  {
    title: "Explore",
    links: [
      ["Homes for sale", "/search"],
      ["Luxury leases", "/search?kind=LEASE"],
      ["Neighborhoods", "/neighborhoods"],
      ["Our advisors", "/agents"],
    ],
  },
  {
    title: "Collections",
    links: [
      ["Beverly Hills", "/search?neighborhood=Beverly%20Hills"],
      ["Malibu", "/search?neighborhood=Malibu"],
      ["Star Island", "/search?neighborhood=Star%20Island"],
      ["Tribeca", "/search?neighborhood=Tribeca"],
      ["Aspen", "/search?neighborhood=Aspen"],
    ],
  },
  {
    title: "Platform",
    links: [
      ["Client portal", "/account"],
      ["Agent workspace", "/agent"],
      ["Brokerage console", "/broker"],
      ["Property management", "/manage"],
    ],
  },
] as const;

export function SiteFooter() {
  return (
    <footer className="mt-24 bg-ink text-ivory">
      <div className="container-page grid gap-12 py-16 md:grid-cols-[1.4fr_repeat(3,1fr)]">
        <div className="space-y-5">
          <Logo className="text-ivory" />
          <p className="max-w-sm text-sm text-ivory/60">
            A modern brokerage and media house for the world&apos;s most remarkable homes — Los Angeles, Miami, New York and Aspen.
          </p>
          <p className="text-xs text-ivory/40">Equal Housing Opportunity. Demo platform — listings and people are fictional.</p>
        </div>
        {COLS.map((c) => (
          <div key={c.title}>
            <p className="mb-4 text-[0.7rem] uppercase tracking-[0.25em] text-gold">{c.title}</p>
            <ul className="space-y-2.5 text-sm text-ivory/75">
              {c.links.map(([label, href]) => (
                <li key={label}>
                  <Link href={href} className="transition-colors hover:text-ivory">
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="border-t border-ivory/10">
        <div className="container-page flex flex-col gap-2 py-6 text-xs text-ivory/45 sm:flex-row sm:justify-between">
          <p>© {new Date().getFullYear()} Aurum Estates. All rights reserved.</p>
          <p>Photography courtesy of Unsplash contributors.</p>
        </div>
      </div>
    </footer>
  );
}
