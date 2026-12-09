import { NextResponse } from "next/server";
import { z } from "zod";
import type { ApiErrorBody, AuthResponse } from "@/lib/api/types";
import { apiUrl, upstreamFetch } from "@/lib/api/upstream";
import { setAuthCookies } from "@/lib/auth/cookies";
import { ROLE_HOME } from "@/lib/auth/constants";

const Body = z.object({ email: z.string().email(), password: z.string().min(1) });

export async function POST(request: Request) {
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: { code: "validation_error", message: "Enter a valid email and password" } }, { status: 422 });
  }
  const res = await upstreamFetch(
    new Request(apiUrl("/auth/login"), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(parsed.data),
      cache: "no-store",
    }),
  );
  const data = (await res.json().catch(() => null)) as AuthResponse | ApiErrorBody | null;
  if (!res.ok || !data || !("access_token" in data)) {
    return NextResponse.json(data ?? { error: { code: "internal_error", message: "Login failed" } }, { status: res.status || 500 });
  }
  const out = NextResponse.json({ user: data.user, home: ROLE_HOME[data.user.role] });
  setAuthCookies(out, data, data.user);
  return out;
}
