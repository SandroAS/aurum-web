"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { MenuIcon, ArrowUpRightIcon } from "lucide-react";
import { MotionConfig, motion } from "framer-motion";
import { Logo } from "@/components/brand/logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import type { SessionHint } from "@/lib/auth/session";
import { cn } from "@/lib/utils";
import { AREA_META, NAV, type Area } from "./nav-config";
import { NotificationBell } from "./notification-bell";
import { UserMenu } from "./user-menu";

function NavLinks({ area, onNavigate }: { area: Area; onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <nav aria-label={AREA_META[area].label} className="flex flex-col gap-6">
      {NAV[area].map((section, i) => (
        <div key={i} className="flex flex-col gap-0.5">
          {section.title ? <p className="mb-1 px-3 text-[0.65rem] font-medium uppercase tracking-[0.22em] text-muted-foreground">{section.title}</p> : null}
          {section.items.map((item) => {
            const active = item.exact ? pathname === item.href : pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={onNavigate}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "group flex items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors",
                  active ? "bg-primary text-primary-foreground shadow-sm" : "text-sidebar-foreground/80 hover:bg-accent hover:text-foreground",
                )}
              >
                <item.icon className={cn("size-4", active ? "text-gold" : "text-muted-foreground group-hover:text-foreground")} aria-hidden />
                {item.label}
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
}

export function AppShell({ area, user, children }: { area: Area; user: SessionHint; children: React.ReactNode }) {
  const meta = AREA_META[area];
  const pathname = usePathname();
  return (
    <div className="min-h-dvh bg-background lg:grid lg:grid-cols-[260px_1fr]">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-md focus:bg-primary focus:px-4 focus:py-2 focus:text-primary-foreground">
        Skip to content
      </a>
      <aside className="sticky top-0 hidden h-dvh flex-col border-r border-sidebar-border bg-sidebar px-4 py-6 lg:flex">
        <Logo href={meta.home} subtitle={meta.label} className="px-2" />
        <div className="mt-10 flex-1 overflow-y-auto">
          <NavLinks area={area} />
        </div>
        <div className="mt-6 rounded-lg border bg-card p-4">
          <p className="eyebrow">{user.org ?? "Aurum"}</p>
          <p className="mt-1 text-sm text-muted-foreground">Browse the public collection as your clients see it.</p>
          <Link href="/" className="mt-3 inline-flex items-center gap-1 text-sm font-medium underline-offset-4 hover:underline">
            Open public site <ArrowUpRightIcon className="size-3.5" />
          </Link>
        </div>
      </aside>
      <div className="flex min-w-0 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b bg-background/85 px-4 backdrop-blur-md sm:px-6 lg:px-10">
          <Sheet>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon-sm" className="lg:hidden" aria-label="Open navigation">
                <MenuIcon />
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="px-4 py-6">
              <SheetTitle className="sr-only">Navigation</SheetTitle>
              <Logo href={meta.home} subtitle={meta.label} className="px-2" />
              <div className="mt-8">
                <NavLinks area={area} />
              </div>
            </SheetContent>
          </Sheet>
          <div className="lg:hidden">
            <Logo href={meta.home} />
          </div>
          <p className="hidden text-sm text-muted-foreground lg:block">
            {meta.label}
            {user.org ? <span className="text-foreground"> · {user.org}</span> : null}
          </p>
          <div className="ml-auto flex items-center gap-1.5">
            <ThemeToggle />
            <NotificationBell />
            <UserMenu user={user} />
          </div>
        </header>
        <main id="main" className="mx-auto w-full max-w-[1400px] flex-1 px-4 py-8 sm:px-6 lg:px-10 lg:py-10">
          <MotionConfig reducedMotion="user">
            {/* Subtle page entrance; skipped automatically for prefers-reduced-motion. */}
            <motion.div key={pathname} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}>
              {children}
            </motion.div>
          </MotionConfig>
        </main>
      </div>
    </div>
  );
}
