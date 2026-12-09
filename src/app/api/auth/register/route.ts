import { NextResponse } from "next/server";
import { z } from "zod";
import type { ApiErrorBody, AuthResponse } from "@/lib/api/types";
import { apiUrl, upstreamFetch } from "@/lib/api/upstream";
import { setAuthCookies } from "@/lib/auth/cookies";

const Body = z.object({ name: z.string().min(2), email: z.string().email(), password: z.string().min(8) });

export async function POST(request: Request) {
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: { code: "validation_error", message: "Check the form fields", details: parsed.error.flatten().fieldErrors } }, { status: 422 });
  }
  const res = await upstreamFetch(
    new Request(apiUrl("/auth/register"), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ...parsed.data, role: "CLIENT" }),
      cache: "no-store",
    }),
  );
  const data = (await res.json().catch(() => null)) as AuthResponse | ApiErrorBody | null;
  if (!res.ok || !data || !("access_token" in data)) return NextResponse.json(data, { status: res.status || 500 });
  const out = NextResponse.json({ user: data.user, home: "/account" }, { status: 201 });
  setAuthCookies(out, data, data.user);
  return out;
}
