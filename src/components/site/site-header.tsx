"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { MenuIcon } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { UserMenu } from "@/components/shell/user-menu";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { useSession } from "@/hooks/use-session";
import { cn } from "@/lib/utils";

const LINKS = [
  { href: "/search", label: "Buy" },
  { href: "/search?kind=LEASE", label: "Lease" },
  { href: "/neighborhoods", label: "Neighborhoods" },
  { href: "/agents", label: "Advisors" },
  { href: "/search?type=ESTATE&sort=price_desc", label: "The Collection" },
];

export function SiteHeader() {
  const pathname = usePathname();
  const overlayRoute = pathname === "/";
  const [scrolled, setScrolled] = useState(false);
  const { data: user, isPending: sessionPending } = useSession();

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 40);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  const overlay = overlayRoute && !scrolled;

  return (
    <header
      className={cn(
        "fixed inset-x-0 top-0 z-40 transition-all duration-500",
        overlay ? "bg-gradient-to-b from-black/50 to-transparent text-white" : "border-b bg-background/90 text-foreground shadow-[0_1px_0_rgba(0,0,0,0.02)] backdrop-blur-md",
      )}
    >
      <div className="container-page flex h-16 items-center gap-6 md:h-20">
        <Logo />
        <nav aria-label="Primary" className="hidden flex-1 items-center justify-center gap-8 lg:flex">
          {LINKS.map((l) => (
            <Link key={l.label} href={l.href} className="text-[0.8rem] uppercase tracking-[0.2em] opacity-85 transition-opacity hover:opacity-100">
              {l.label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <ThemeToggle className={cn(overlay && "text-white hover:bg-white/15 hover:text-white")} />
          {sessionPending ? (
            <span className="hidden size-8 sm:block" aria-hidden />
          ) : user ? (
            <UserMenu user={user} compact />
          ) : (
            <Button asChild variant={overlay ? "glass" : "outline"} size="sm" className="hidden sm:inline-flex">
              <Link href="/login">Sign in</Link>
            </Button>
          )}
          <Sheet>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon-sm" className={cn("lg:hidden", overlay && "text-white hover:bg-white/15 hover:text-white")} aria-label="Open menu">
                <MenuIcon />
              </Button>
            </SheetTrigger>
            <SheetContent side="right" className="p-6">
              <SheetTitle className="sr-only">Menu</SheetTitle>
              <Logo />
              <nav aria-label="Mobile" className="mt-10 flex flex-col gap-5">
                {LINKS.map((l) => (
                  <Link key={l.label} href={l.href} className="font-serif text-2xl">
                    {l.label}
                  </Link>
                ))}
                {!user ? (
                  <Link href="/login" className="font-serif text-2xl text-gold-strong">
                    Sign in
                  </Link>
                ) : null}
              </nav>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  );
}
