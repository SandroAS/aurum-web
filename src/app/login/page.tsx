import type { Metadata } from "next";
import Image from "next/image";
import { Suspense } from "react";
import { Logo } from "@/components/brand/logo";
import { LoginForm } from "@/components/auth/login-form";

export const metadata: Metadata = { title: "Sign in", robots: { index: false } };

export default function LoginPage() {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[1.1fr_1fr]">
      <div className="relative hidden overflow-hidden bg-ink lg:block">
        <Image
          src="https://images.unsplash.com/photo-1613977257363-707ba9348227?auto=format&fit=crop&w=1800&q=80"
          alt="A modern villa with a reflecting pool at dusk"
          fill
          priority
          sizes="55vw"
          className="animate-ken-burns object-cover opacity-80"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-black/30" />
        <div className="absolute inset-x-12 bottom-14 text-ivory">
          <p className="eyebrow text-gold">Members</p>
          <p className="mt-4 max-w-lg font-serif text-5xl leading-[1.05]">Every showing, offer and closing — in one private place.</p>
        </div>
      </div>
      <div className="flex flex-col px-6 py-10 sm:px-12">
        <Logo />
        <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-10">
          <Suspense>
            <LoginForm />
          </Suspense>
        </div>
      </div>
    </div>
  );
}
