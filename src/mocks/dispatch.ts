import "server-only";
import { getResponse } from "msw";
import { handlers } from "./handlers";

/**
 * Resolve an API request against the MSW handlers in-process.
 * Used by the BFF when NEXT_PUBLIC_API_MOCKING=true, so server components,
 * route handlers and (through the proxy) the browser all share one mock world.
 */
export async function mockFetch(input: Request): Promise<Response> {
  const res = await getResponse(handlers, input);
  if (res) return res;
  return Response.json({ error: { code: "not_found", message: `No mock for ${input.method} ${new URL(input.url).pathname}` } }, { status: 404 });
}
