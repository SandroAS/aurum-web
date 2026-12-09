import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { apiUrl, upstreamFetch } from "@/lib/api/upstream";
import { clearAuthCookies } from "@/lib/auth/cookies";
import { REFRESH_COOKIE } from "@/lib/auth/constants";

export async function POST() {
  const jar = await cookies();
  const refresh = jar.get(REFRESH_COOKIE)?.value;
  if (refresh) {
    // Best effort: revoke server-side, but always clear local cookies.
    await upstreamFetch(
      new Request(apiUrl("/auth/logout"), {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ refresh_token: refresh }),
      }),
    ).catch(() => undefined);
  }
  const res = new NextResponse(null, { status: 204 });
  clearAuthCookies(res);
  return res;
}
