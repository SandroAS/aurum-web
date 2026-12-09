import "server-only";
import { API_MOCKING, API_URL } from "@/lib/env";

/**
 * Single egress point from the Next server to the Aurum API.
 * In mock mode the request is resolved in-process by the MSW handlers.
 */
export async function upstreamFetch(input: Request, init?: RequestInit): Promise<Response> {
  if (API_MOCKING) {
    const { mockFetch } = await import("@/mocks/dispatch");
    return mockFetch(init ? new Request(input, init) : input);
  }
  return fetch(input, init);
}

export const apiUrl = (path: string) => `${API_URL}${path.startsWith("/") ? path : `/${path}`}`;
