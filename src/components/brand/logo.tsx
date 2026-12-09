import Link from "next/link";
import { cn } from "@/lib/utils";

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden className={cn("size-7", className)}>
      <rect x="1" y="1" width="30" height="30" rx="2" fill="none" stroke="currentColor" strokeWidth="1.2" />
      <path d="M8 24 L16 7 L24 24" fill="none" stroke="var(--gold)" strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M11.2 18 H20.8" stroke="currentColor" strokeWidth="1.2" />
    </svg>
  );
}

export function Logo({ className, href = "/", subtitle }: { className?: string; href?: string; subtitle?: string }) {
  return (
    <Link href={href} className={cn("group inline-flex items-center gap-2.5", className)} aria-label="Aurum home">
      <LogoMark />
      <span className="flex flex-col leading-none">
        <span className="font-serif text-xl tracking-[0.2em]">AURUM</span>
        {subtitle ? <span className="mt-1 text-[0.6rem] uppercase tracking-[0.3em] text-muted-foreground">{subtitle}</span> : null}
      </span>
    </Link>
  );
}
