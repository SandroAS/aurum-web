import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-6 px-6 text-center">
      <Logo />
      <p className="eyebrow">404</p>
      <h1 className="font-serif text-4xl md:text-6xl">This address is off the map</h1>
      <p className="max-w-md text-muted-foreground">The page you&apos;re looking for has moved, sold, or never existed.</p>
      <div className="flex gap-3">
        <Button asChild>
          <Link href="/search">Browse homes</Link>
        </Button>
        <Button asChild variant="outline">
          <Link href="/">Return home</Link>
        </Button>
      </div>
    </div>
  );
}
