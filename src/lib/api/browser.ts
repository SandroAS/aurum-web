import { createAurumClient } from "./client";

/**
 * Browser client. Talks only to the Next BFF (`/api/proxy/*`), which attaches
 * the bearer from httpOnly cookies and transparently refreshes on 401 —
 * tokens never touch JavaScript.
 */
export const api = createAurumClient({
  baseUrl: typeof window === "undefined" ? "http://localhost/api/proxy" : `${window.location.origin}/api/proxy`,
  // Resolve `fetch` per call, not at import: instrumentation (MSW, OTel, test spies) patches it later.
  fetch: (request) => globalThis.fetch(request),
});
