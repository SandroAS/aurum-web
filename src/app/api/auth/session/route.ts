import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { SESSION_COOKIE } from "@/lib/auth/constants";
import { decodeSession } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

/** Returns the non-secret session hint so client components can render the user menu. */
export async function GET() {
  const jar = await cookies();
  return NextResponse.json({ user: decodeSession(jar.get(SESSION_COOKIE)?.value) }, { headers: { "cache-control": "no-store" } });
}
